package com.reservation.notification.repository;

import com.reservation.notification.entity.Notification;
import com.reservation.notification.entity.NotificationType;
import com.reservation.reservation.entity.Reservation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findTop30ByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    long countByUserIdAndReadFalse(Long userId);

    boolean existsByReservationIdAndType(Long reservationId, NotificationType type);

    @Modifying
    @Query("UPDATE Notification n SET n.read = true WHERE n.userId = :userId AND n.read = false")
    int markAllRead(@Param("userId") Long userId);

    /** 이용 30분 전 알림 대상: 곧 시작하는 확정 예약 */
    @Query("""
        SELECT r FROM Reservation r JOIN FETCH r.space
        WHERE r.status = com.reservation.reservation.entity.ReservationStatus.CONFIRMED
          AND r.startAt > :from AND r.startAt <= :to
    """)
    List<Reservation> findConfirmedStartingBetween(@Param("from") LocalDateTime from,
                                                   @Param("to") LocalDateTime to);
}
