package com.reservation.notification.dto;

import com.reservation.notification.entity.WaitlistAlert;

import java.time.LocalDateTime;

public final class WaitlistDtos {

    private WaitlistDtos() {
    }

    /** 빈자리 알림 신청 */
    public record WaitlistCreateRequest(Long spaceId, LocalDateTime startAt, LocalDateTime endAt) {
    }

    public record WaitlistResponse(
            Long id,
            Long spaceId,
            String spaceName,
            LocalDateTime startAt,
            LocalDateTime endAt,
            String status,
            LocalDateTime createdAt
    ) {
        public static WaitlistResponse of(WaitlistAlert a, String spaceName) {
            return new WaitlistResponse(a.getId(), a.getSpaceId(), spaceName, a.getStartAt(), a.getEndAt(),
                    a.getStatus().name(), a.getCreatedAt());
        }
    }
}
