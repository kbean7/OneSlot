
package com.reservation.reservation.controller;

import com.reservation.global.security.LoginUser;
import com.reservation.reservation.dto.ReservationCreateRequest;
import com.reservation.reservation.entity.Reservation;
import com.reservation.reservation.service.OptimisticReservationService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/reservations/experiments")
public class OptimisticReservationController {

    private final OptimisticReservationService optimisticReservationService;

    public OptimisticReservationController(
            OptimisticReservationService optimisticReservationService
    ) {
        this.optimisticReservationService = optimisticReservationService;
    }

    // ========================================
    // 낙관적 락 방식 예약 생성
    // ========================================

    @PostMapping("/optimistic")
    public ResponseEntity<Map<String, Object>> createOptimisticReservation(
            @AuthenticationPrincipal LoginUser loginUser,
            @RequestBody ReservationCreateRequest request
    ) {

        // 로그인 여부 확인
        if (loginUser == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "로그인이 필요합니다."
            );
        }

        // JWT 인증 정보에서 사용자 ID 추출
        Long userId = loginUser.id();

        Reservation reservation =
                optimisticReservationService.createReservation(
                        userId,
                        request.spaceId(),
                        request.startAt(),
                        request.endAt()
                );

        return ResponseEntity.status(HttpStatus.CREATED).body(
                Map.of(
                        "reservationId", reservation.getId(),
                        "userId", reservation.getUserId(),
                        "spaceId", reservation.getSpace().getId(),
                        "startAt", reservation.getStartAt().toString(),
                        "endAt", reservation.getEndAt().toString(),
                        "status", reservation.getStatus().name(),
                        "lockType", "OPTIMISTIC"
                )
        );
    }
}
