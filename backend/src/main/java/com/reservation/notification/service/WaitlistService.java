package com.reservation.notification.service;

import com.reservation.notification.dto.WaitlistDtos.WaitlistCreateRequest;
import com.reservation.notification.dto.WaitlistDtos.WaitlistResponse;
import com.reservation.notification.entity.NotificationType;
import com.reservation.notification.entity.WaitlistAlert;
import com.reservation.notification.entity.WaitlistStatus;
import com.reservation.notification.repository.WaitlistAlertRepository;
import com.reservation.reservation.entity.Reservation;
import com.reservation.reservation.entity.ReservationStatus;
import com.reservation.reservation.repository.ReservationRepository;
import com.reservation.space.entity.Space;
import com.reservation.space.repository.SpaceRepository;
import com.reservation.space.service.SpaceService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 빈자리 알림 (담당: 양가연)
 * 꽉 찬 시간에 신청 → 그 시간의 예약이 취소·환불·만료되어 완전히 비면 🔔 알림
 */
@Service
public class WaitlistService {

    static final int MAX_WAITING_PER_USER = 10;
    private static final List<ReservationStatus> OCCUPIED =
            List.of(ReservationStatus.PENDING_PAYMENT, ReservationStatus.CONFIRMED);
    private static final DateTimeFormatter SLOT_FORMAT = DateTimeFormatter.ofPattern("M/d HH:mm");
    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");

    private final WaitlistAlertRepository waitlistRepository;
    private final ReservationRepository reservationRepository;
    private final SpaceRepository spaceRepository;
    private final SpaceService spaceService;
    private final NotificationService notificationService;
    private final Clock clock;

    public WaitlistService(WaitlistAlertRepository waitlistRepository,
                           ReservationRepository reservationRepository,
                           SpaceRepository spaceRepository,
                           SpaceService spaceService,
                           NotificationService notificationService,
                           Clock clock) {
        this.waitlistRepository = waitlistRepository;
        this.reservationRepository = reservationRepository;
        this.spaceRepository = spaceRepository;
        this.spaceService = spaceService;
        this.notificationService = notificationService;
        this.clock = clock;
    }

    @Transactional
    public WaitlistResponse subscribe(Long userId, WaitlistCreateRequest request) {
        if (request == null || request.spaceId() == null || request.startAt() == null || request.endAt() == null) {
            throw error(HttpStatus.BAD_REQUEST, "공간과 시간을 선택해 주세요.");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        if (!request.startAt().isAfter(now)) {
            throw error(HttpStatus.BAD_REQUEST, "이미 지난 시간은 신청할 수 없습니다.");
        }
        Space space = spaceRepository.findById(request.spaceId())
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "공간을 찾을 수 없습니다."));
        spaceService.validateWithinOperatingHours(space.getId(), request.startAt(), request.endAt());

        List<Reservation> occupied = reservationRepository.findOverlappingReservations(
                space.getId(), request.startAt(), request.endAt(), OCCUPIED);
        if (occupied.isEmpty()) {
            throw error(HttpStatus.CONFLICT, "지금 바로 예약할 수 있는 시간이에요. 예약하기를 눌러 주세요.");
        }
        if (occupied.stream().anyMatch(r -> userId.equals(r.getUserId()))) {
            throw error(HttpStatus.CONFLICT, "이미 내가 예약한 시간이에요.");
        }
        if (waitlistRepository.existsByUserIdAndSpaceIdAndStartAtAndEndAtAndStatus(
                userId, space.getId(), request.startAt(), request.endAt(), WaitlistStatus.WAITING)) {
            throw error(HttpStatus.CONFLICT, "이미 빈자리 알림을 신청한 시간이에요.");
        }
        if (waitlistRepository.countByUserIdAndStatus(userId, WaitlistStatus.WAITING) >= MAX_WAITING_PER_USER) {
            throw error(HttpStatus.CONFLICT, "빈자리 알림은 최대 " + MAX_WAITING_PER_USER + "개까지 신청할 수 있어요.");
        }

        WaitlistAlert saved = waitlistRepository.save(
                WaitlistAlert.waiting(userId, space.getId(), request.startAt(), request.endAt(), now));
        return WaitlistResponse.of(saved, space.getName());
    }

    @Transactional(readOnly = true)
    public List<WaitlistResponse> getMine(Long userId) {
        List<WaitlistAlert> alerts = waitlistRepository.findTop30ByUserIdOrderByCreatedAtDescIdDesc(userId);
        Map<Long, String> names = spaceRepository.findAllById(
                        alerts.stream().map(WaitlistAlert::getSpaceId).distinct().toList())
                .stream().collect(Collectors.toMap(Space::getId, Space::getName, (a, b) -> a));
        return alerts.stream()
                .map(a -> WaitlistResponse.of(a, names.getOrDefault(a.getSpaceId(), "공간")))
                .toList();
    }

    @Transactional
    public void cancel(Long alertId, Long userId) {
        WaitlistAlert alert = waitlistRepository.findById(alertId)
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "빈자리 알림을 찾을 수 없습니다."));
        if (!alert.getUserId().equals(userId)) {
            throw error(HttpStatus.FORBIDDEN, "본인의 신청만 취소할 수 있습니다.");
        }
        if (alert.getStatus() == WaitlistStatus.WAITING) {
            alert.cancel();
        }
    }

    /**
     * 예약이 취소·환불·만료되어 시간이 풀렸을 때 호출.
     * 겹치는 신청 중 원하는 시간이 "완전히" 빈 것만 알림을 보낸다.
     *
     * @return 알림 보낸 건수
     */
    @Transactional
    public int notifyFreedSlot(Long spaceId, String spaceName, LocalDateTime freedStart, LocalDateTime freedEnd) {
        LocalDateTime now = LocalDateTime.now(clock);
        List<WaitlistAlert> candidates = waitlistRepository.findWaitingOverlapping(spaceId, freedStart, freedEnd, now);
        int sent = 0;
        for (WaitlistAlert a : candidates) {
            boolean stillTaken = !reservationRepository.findOverlappingReservations(
                    spaceId, a.getStartAt(), a.getEndAt(), OCCUPIED).isEmpty();
            if (stillTaken) {
                continue;
            }
            a.markNotified(now);
            notificationService.create(a.getUserId(), NotificationType.SLOT_OPENED,
                    "빈자리가 생겼어요",
                    spaceName + " " + a.getStartAt().format(SLOT_FORMAT) + "~" + a.getEndAt().format(TIME_FORMAT)
                            + " 자리가 비었어요. 먼저 예약하는 분이 가져가요!",
                    spaceId, null, a.getStartAt(), a.getEndAt());
            sent++;
        }
        return sent;
    }

    @Transactional
    public int expirePast() {
        return waitlistRepository.expirePast(LocalDateTime.now(clock));
    }

    private static ResponseStatusException error(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}
