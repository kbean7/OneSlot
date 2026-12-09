package com.reservation.notification.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** 사용자 알림 (화면 위쪽 🔔 목록에 쌓이는 기록) */
@Entity
@Table(name = "notifications",
        indexes = {
                @Index(name = "idx_notifications_user_created", columnList = "user_id, created_at"),
                @Index(name = "idx_notifications_reservation_type", columnList = "reservation_id, type")
        })
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private NotificationType type;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(nullable = false, length = 300)
    private String message;

    @Column(name = "space_id")
    private Long spaceId;

    @Column(name = "reservation_id")
    private Long reservationId;

    /** 빈자리·예약 시간 (화면에서 "지금 예약하기"로 바로 예약 창을 채울 때 사용) */
    @Column(name = "slot_start_at")
    private LocalDateTime slotStartAt;

    @Column(name = "slot_end_at")
    private LocalDateTime slotEndAt;

    @Column(name = "is_read", nullable = false)
    private boolean read;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public static Notification of(Long userId, NotificationType type, String title, String message,
                                  Long spaceId, Long reservationId,
                                  LocalDateTime slotStartAt, LocalDateTime slotEndAt, LocalDateTime now) {
        Notification n = new Notification();
        n.userId = userId;
        n.type = type;
        n.title = title;
        n.message = message;
        n.spaceId = spaceId;
        n.reservationId = reservationId;
        n.slotStartAt = slotStartAt;
        n.slotEndAt = slotEndAt;
        n.read = false;
        n.createdAt = now;
        return n;
    }

    public void markRead() {
        this.read = true;
    }
}
