package com.reservation.reservation.service;

import com.reservation.space.entity.Space;

import java.time.Duration;
import java.time.LocalDateTime;

/**
 * 예약 금액 계산
 * 금액 = 시간당 요금 × 이용 분 ÷ 60, 원 단위 내림
 * 예) 시간당 13,000원 × 70분 = 15,166.66… → 15,166원
 */
public final class PriceCalculator {

    /** 공간에 요금이 없을 때 쓰는 기본 시간당 요금 */
    public static final int DEFAULT_PRICE_PER_HOUR = 10_000;

    private PriceCalculator() {
    }

    public static int calculate(Space space, LocalDateTime startAt, LocalDateTime endAt) {
        Integer perHour = space.getPricePerHour();
        int pricePerHour = (perHour == null || perHour <= 0) ? DEFAULT_PRICE_PER_HOUR : perHour;
        long minutes = Duration.between(startAt, endAt).toMinutes();
        return (int) (pricePerHour * minutes / 60);
    }
}
