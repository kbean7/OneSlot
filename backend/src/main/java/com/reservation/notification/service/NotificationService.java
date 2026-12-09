package com.reservation.notification.service;

import com.reservation.notification.dto.NotificationResponse;
import com.reservation.notification.entity.Notification;
import com.reservation.notification.entity.NotificationType;
import com.reservation.notification.repository.NotificationRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

/** 🔔 알림 조회·읽음 처리·저장 (담당: 양가연) */
@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final Clock clock;

    public NotificationService(NotificationRepository notificationRepository, Clock clock) {
        this.notificationRepository = notificationRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> getMine(Long userId) {
        return notificationRepository.findTop30ByUserIdOrderByCreatedAtDescIdDesc(userId)
                .stream().map(NotificationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public long countUnread(Long userId) {
        return notificationRepository.countByUserIdAndReadFalse(userId);
    }

    @Transactional
    public void markRead(Long notificationId, Long userId) {
        Notification n = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "알림을 찾을 수 없습니다."));
        if (!n.getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "본인의 알림만 읽음 처리할 수 있습니다.");
        }
        n.markRead();
    }

    @Transactional
    public int markAllRead(Long userId) {
        return notificationRepository.markAllRead(userId);
    }

    /** 알림 저장. 호출하는 쪽 트랜잭션에 참여한다. */
    @Transactional
    public Notification create(Long userId, NotificationType type, String title, String message,
                               Long spaceId, Long reservationId,
                               LocalDateTime slotStartAt, LocalDateTime slotEndAt) {
        return notificationRepository.save(Notification.of(userId, type, title, message,
                spaceId, reservationId, slotStartAt, slotEndAt, LocalDateTime.now(clock)));
    }

    public boolean alreadySent(Long reservationId, NotificationType type) {
        return notificationRepository.existsByReservationIdAndType(reservationId, type);
    }
}
