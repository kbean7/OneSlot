
package com.reservation.reservation.controller;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.reservation.global.security.LoginUser;
import com.reservation.reservation.dto.AvailabilityResponse;
import com.reservation.reservation.dto.ReservationCreateRequest;
import com.reservation.reservation.dto.ReservationUpdateRequest;
import com.reservation.reservation.entity.Reservation;
import com.reservation.reservation.entity.ReservationStatus;
import com.reservation.reservation.service.ReservationService;

@RestController
@RequestMapping("/api/reservations")
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(
            ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    // ========================================
    // 1. 예약 생성
    // ========================================

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(
            @AuthenticationPrincipal LoginUser loginUser,
            @RequestBody ReservationCreateRequest request) {

        Long userId = getLoginUserId(loginUser);

        Reservation r = reservationService.createReservation(
                userId,
                request.spaceId(),
                request.startAt(),
                request.endAt()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(
                Map.of(
                        "reservationId", r.getId(),
                        "spaceId", r.getSpace().getId(),
                        "status", r.getStatus().name(),
                        "effectiveStatus", getEffectiveStatus(r),
                        "expiresAt", getExpiresAt(r),
                        "totalPrice", getTotalPrice(r)
                )
        );
    }

    // ========================================
    // 2. 로그인 사용자 예약 목록 조회
    // ========================================

    @GetMapping("/me")
    public List<Map<String, Object>> getMyReservations(
            @AuthenticationPrincipal LoginUser loginUser) {

        Long userId = getLoginUserId(loginUser);

        return reservationService.getMyReservations(userId)
                .stream()
                .map(r -> Map.<String, Object>of(
                        "reservationId", r.getId(),
                        "spaceId", r.getSpace().getId(),
                        "startAt", r.getStartAt().toString(),
                        "endAt", r.getEndAt().toString(),
                        "status", r.getStatus().name(),
                        "effectiveStatus", getEffectiveStatus(r),
                        "expiresAt", getExpiresAt(r),
                        "totalPrice", getTotalPrice(r)
                ))
                .toList();
    }

    // ========================================
    // 3. 캘린더 예약 가능 시간 조회
    // ========================================

    @GetMapping("/spaces/{spaceId}/availability")
    public AvailabilityResponse getAvailability(
            @AuthenticationPrincipal LoginUser loginUser,
            @PathVariable Long spaceId,
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate date) {

        getLoginUserId(loginUser);

        return reservationService.getAvailability(
                spaceId,
                date
        );
    }

    // ========================================
    // 4. 예약 상세 조회
    // ========================================

    @GetMapping("/{reservationId}")
    public Map<String, Object> getReservation(
            @AuthenticationPrincipal LoginUser loginUser,
            @PathVariable Long reservationId) {

        Long userId = getLoginUserId(loginUser);

        Reservation r =
                reservationService.getReservation(reservationId);

        // 본인 예약인지 확인
        if (!userId.equals(r.getUserId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "본인의 예약만 조회할 수 있습니다."
            );
        }

        return Map.of(
                "reservationId", r.getId(),
                "userId", r.getUserId(),
                "spaceId", r.getSpace().getId(),
                "startAt", r.getStartAt().toString(),
                "endAt", r.getEndAt().toString(),
                "status", r.getStatus().name(),
                "effectiveStatus", getEffectiveStatus(r),
                "expiresAt", getExpiresAt(r),
                        "totalPrice", getTotalPrice(r)
        );
    }

    // ========================================
    // 5. 예약 변경
    // ========================================

    @PatchMapping("/{reservationId}")
    public Map<String, Object> updateReservation(
            @AuthenticationPrincipal LoginUser loginUser,
            @PathVariable Long reservationId,
            @RequestBody ReservationUpdateRequest request) {

        Long userId = getLoginUserId(loginUser);

        Reservation r = reservationService.updateReservation(
                reservationId,
                userId,
                request.startAt(),
                request.endAt()
        );

        return Map.of(
                "reservationId", r.getId(),
                "spaceId", r.getSpace().getId(),
                "startAt", r.getStartAt().toString(),
                "endAt", r.getEndAt().toString(),
                "status", r.getStatus().name(),
                "effectiveStatus", getEffectiveStatus(r),
                "expiresAt", getExpiresAt(r),
                        "totalPrice", getTotalPrice(r)
        );
    }

    // ========================================
    // 6. 예약 취소
    // ========================================

    @PatchMapping("/{reservationId}/cancel")
    public Map<String, Object> cancelReservation(
            @AuthenticationPrincipal LoginUser loginUser,
            @PathVariable Long reservationId) {

        Long userId = getLoginUserId(loginUser);

        Reservation reservation =
                reservationService.cancelReservation(
                        reservationId,
                        userId
                );

        return Map.of(
                "reservationId", reservation.getId(),
                "userId", reservation.getUserId(),
                "spaceId", reservation.getSpace().getId(),
                "status", reservation.getStatus().name(),
                "effectiveStatus", getEffectiveStatus(reservation),
                "message", "예약이 취소되었습니다."
        );
    }

    // ========================================
    // 7. 로그인 사용자 ID 반환
    // ========================================

    private int getTotalPrice(Reservation reservation) {

        // Map.of는 null을 허용하지 않으므로 금액이 없던 예전 예약은 0으로 반환
        return reservation.getTotalPrice() == null
                ? 0
                : reservation.getTotalPrice();
    }

    private Long getLoginUserId(LoginUser loginUser) {

        if (loginUser == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "로그인이 필요합니다."
            );
        }

        return loginUser.id();
    }

    // ========================================
    // 8. 실제 유효 예약 상태 확인
    // ========================================

    private String getEffectiveStatus(Reservation reservation) {

        // 결제대기 상태이지만 만료 시간이 지난 경우
        if (reservation.getStatus()
                == ReservationStatus.PENDING_PAYMENT
                && (reservation.getExpiresAt() == null
                || !reservation.getExpiresAt()
                        .isAfter(LocalDateTime.now()))) {

            return ReservationStatus.EXPIRED.name();
        }

        // 그 외에는 기존 예약 상태 반환
        return reservation.getStatus().name();
    }

    // ========================================
    // 9. 결제대기 만료 시간 반환
    // ========================================

    private String getExpiresAt(Reservation reservation) {

        return reservation.getExpiresAt() == null
                ? ""
                : reservation.getExpiresAt().toString();
    }
}
