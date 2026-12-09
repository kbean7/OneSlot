package com.reservation.notification.repository;

import com.reservation.notification.entity.WaitlistAlert;
import com.reservation.notification.entity.WaitlistStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface WaitlistAlertRepository extends JpaRepository<WaitlistAlert, Long> {

    /** 풀린 시간과 겹치는, 아직 기다리는 중인 신청 (먼저 신청한 순) */
    @Query("""
        SELECT a FROM WaitlistAlert a
        WHERE a.spaceId = :spaceId
          AND a.status = com.reservation.notification.entity.WaitlistStatus.WAITING
          AND a.startAt < :endAt
          AND a.endAt > :startAt
          AND a.startAt > :now
        ORDER BY a.createdAt ASC, a.id ASC
    """)
    List<WaitlistAlert> findWaitingOverlapping(@Param("spaceId") Long spaceId,
                                               @Param("startAt") LocalDateTime startAt,
                                               @Param("endAt") LocalDateTime endAt,
                                               @Param("now") LocalDateTime now);

    boolean existsByUserIdAndSpaceIdAndStartAtAndEndAtAndStatus(Long userId, Long spaceId,
                                                                LocalDateTime startAt, LocalDateTime endAt,
                                                                WaitlistStatus status);

    long countByUserIdAndStatus(Long userId, WaitlistStatus status);

    List<WaitlistAlert> findTop30ByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    /** 원하던 시간이 지난 신청은 종료 */
    @Modifying
    @Query("""
        UPDATE WaitlistAlert a SET a.status = com.reservation.notification.entity.WaitlistStatus.EXPIRED
        WHERE a.status = com.reservation.notification.entity.WaitlistStatus.WAITING AND a.startAt <= :now
    """)
    int expirePast(@Param("now") LocalDateTime now);
}
