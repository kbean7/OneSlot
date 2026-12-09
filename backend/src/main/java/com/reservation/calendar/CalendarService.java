package com.reservation.calendar;

import com.reservation.calendar.CalendarDtos.CalendarDay;
import com.reservation.calendar.CalendarDtos.CalendarMonthResponse;
import com.reservation.reservation.entity.Reservation;
import com.reservation.reservation.entity.ReservationStatus;
import com.reservation.reservation.repository.ReservationRepository;
import com.reservation.space.entity.OperatingWindow;
import com.reservation.space.entity.Space;
import com.reservation.space.repository.SpaceRepository;
import com.reservation.space.service.SpaceService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 공간 예약 화면의 월간 달력 (담당: 양가연)
 * 날짜마다 예약률과 상태(여유·거의 참·마감·휴무)를 계산한다.
 */
@Service
public class CalendarService {

    static final int MIN_BOOKING_MINUTES = 60;
    static final int BUSY_RATE = 70;
    private static final int SLOT_MINUTES = 10;
    private static final List<ReservationStatus> OCCUPIED =
            List.of(ReservationStatus.PENDING_PAYMENT, ReservationStatus.CONFIRMED);

    private final SpaceRepository spaceRepository;
    private final SpaceService spaceService;
    private final ReservationRepository reservationRepository;
    private final Clock clock;

    public CalendarService(SpaceRepository spaceRepository,
                           SpaceService spaceService,
                           ReservationRepository reservationRepository,
                           Clock clock) {
        this.spaceRepository = spaceRepository;
        this.spaceService = spaceService;
        this.reservationRepository = reservationRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CalendarMonthResponse getMonth(String monthText, Long spaceId, Long userId) {
        YearMonth month = parseMonth(monthText);
        List<Space> spaces = spaceId == null
                ? spaceRepository.findByActiveTrue()
                : List.of(spaceRepository.findById(spaceId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "공간을 찾을 수 없습니다.")));

        LocalDateTime monthStart = month.atDay(1).atStartOfDay();
        LocalDateTime monthEnd = month.plusMonths(1).atDay(1).atStartOfDay();

        // 공간별 이번 달 예약 (만료된 결제대기 제외)
        Map<Long, List<Reservation>> bySpace = new HashMap<>();
        for (Space s : spaces) {
            bySpace.put(s.getId(), reservationRepository.findOverlappingReservations(
                    s.getId(), monthStart, monthEnd, OCCUPIED));
        }

        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        List<CalendarDay> days = new ArrayList<>();

        for (int d = 1; d <= month.lengthOfMonth(); d++) {
            LocalDate date = month.atDay(d);
            boolean mine = false;
            long openMinutes = 0;
            long bookedMinutes = 0;
            int availableSpaces = 0;
            boolean anyOpen = false;

            for (Space s : spaces) {
                List<Reservation> reservations = bySpace.get(s.getId());
                if (userId != null) {
                    mine |= reservations.stream().anyMatch(r ->
                            userId.equals(r.getUserId()) && r.getStartAt().toLocalDate().equals(date));
                }
                OperatingWindow w = spaceService.getOperatingWindow(s.getId(), date);
                if (w.closed()) {
                    continue;
                }
                anyOpen = true;
                LocalDateTime open = date.atTime(w.open());
                LocalDateTime close = date.atTime(w.close());
                if (date.equals(today)) {
                    open = max(open, ceilToSlot(now));   // 오늘은 지금 이후만 계산
                }
                if (!open.isBefore(close)) {
                    continue;
                }

                List<Reservation> sameDay = reservations.stream()
                        .filter(r -> r.getStartAt().isBefore(date.plusDays(1).atStartOfDay())
                                && r.getEndAt().isAfter(date.atStartOfDay()))
                        .toList();
                openMinutes += Duration.between(open, close).toMinutes();
                bookedMinutes += bookedMinutes(sameDay, open, close);
                if (hasFreeBlock(sameDay, open, close)) {
                    availableSpaces++;
                }
            }

            int rate = openMinutes == 0 ? 0 : (int) Math.min(100, bookedMinutes * 100 / openMinutes);
            String status;
            if (date.isBefore(today)) {
                status = "PAST";
            } else if (!anyOpen) {
                status = "CLOSED";
            } else if (openMinutes == 0) {
                status = "PAST";            // 오늘 운영 시간이 이미 끝남
            } else if (availableSpaces == 0) {
                status = "FULL";
            } else if (rate >= BUSY_RATE) {
                status = "BUSY";
            } else {
                status = "FREE";
            }
            days.add(new CalendarDay(date, status, rate, availableSpaces, mine));
        }
        return new CalendarMonthResponse(month.toString(), spaceId, days);
    }

    /** [open, close) 안에서 예약이 차지한 분 (겹치는 예약은 한 번만 셈) */
    private static long bookedMinutes(List<Reservation> reservations, LocalDateTime open, LocalDateTime close) {
        long total = 0;
        for (LocalDateTime t = open; t.isBefore(close); t = t.plusMinutes(SLOT_MINUTES)) {
            if (isTaken(reservations, t, t.plusMinutes(SLOT_MINUTES))) {
                total += SLOT_MINUTES;
            }
        }
        return total;
    }

    /** 10분 단위로 시작해 1시간 이상 연속으로 빈 시간이 있는지 */
    private static boolean hasFreeBlock(List<Reservation> reservations, LocalDateTime open, LocalDateTime close) {
        for (LocalDateTime t = open; !t.plusMinutes(MIN_BOOKING_MINUTES).isAfter(close); t = t.plusMinutes(SLOT_MINUTES)) {
            if (!isTaken(reservations, t, t.plusMinutes(MIN_BOOKING_MINUTES))) {
                return true;
            }
        }
        return false;
    }

    private static boolean isTaken(List<Reservation> reservations, LocalDateTime start, LocalDateTime end) {
        for (Reservation r : reservations) {
            if (r.getStartAt().isBefore(end) && r.getEndAt().isAfter(start)) {
                return true;
            }
        }
        return false;
    }

    private static LocalDateTime ceilToSlot(LocalDateTime t) {
        LocalDateTime base = t.withSecond(0).withNano(0);
        int rem = base.getMinute() % SLOT_MINUTES;
        if (rem != 0 || t.getSecond() != 0 || t.getNano() != 0) {
            base = base.plusMinutes(SLOT_MINUTES - rem);
        }
        return base;
    }

    private static LocalDateTime max(LocalDateTime a, LocalDateTime b) {
        return a.isAfter(b) ? a : b;
    }

    private YearMonth parseMonth(String text) {
        if (text == null || text.isBlank()) {
            return YearMonth.now(clock);
        }
        try {
            return YearMonth.parse(text);
        } catch (DateTimeParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "month 형식은 YYYY-MM 입니다.");
        }
    }
}
