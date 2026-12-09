package com.reservation.notification.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 빈자리 알림 신청 (우리 서비스만의 기능)
 * 원하는 시간이 꽉 찼을 때 신청해 두면, 그 시간의 예약이 취소·만료되어 비는 순간 🔔 알림을 보낸다.
 */
@Entity
@Table(name = "waitlist_alerts",
        indexes = @Index(name = "idx_waitlist_space_status_start", columnList = "space_id, status, start_at"))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WaitlistAlert {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "space_id", nullable = false)
    private Long spaceId;

    @Column(name = "start_at", nullable = false)
    private LocalDateTime startAt;

    @Column(name = "end_at", nullable = false)
    private LocalDateTime endAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private WaitlistStatus status;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "notified_at")
    private LocalDateTime notifiedAt;

    public static WaitlistAlert waiting(Long userId, Long spaceId, LocalDateTime startAt,
                                        LocalDateTime endAt, LocalDateTime now) {
        WaitlistAlert a = new WaitlistAlert();
        a.userId = userId;
        a.spaceId = spaceId;
        a.startAt = startAt;
        a.endAt = endAt;
        a.status = WaitlistStatus.WAITING;
        a.createdAt = now;
        return a;
    }

    public void markNotified(LocalDateTime now) {
        this.status = WaitlistStatus.NOTIFIED;
        this.notifiedAt = now;
    }

    public void cancel() {
        this.status = WaitlistStatus.CANCELED;
    }
}
