package com.reservation.notification.dto;

import com.reservation.notification.entity.Notification;

import java.time.LocalDateTime;

public record NotificationResponse(
        Long id,
        String type,
        String title,
        String message,
        Long spaceId,
        Long reservationId,
        LocalDateTime slotStartAt,
        LocalDateTime slotEndAt,
        boolean read,
        LocalDateTime createdAt
) {
    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getType().name(), n.getTitle(), n.getMessage(),
                n.getSpaceId(), n.getReservationId(), n.getSlotStartAt(), n.getSlotEndAt(),
                n.isRead(), n.getCreatedAt());
    }
}
