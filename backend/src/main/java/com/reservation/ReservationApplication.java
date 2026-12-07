package com.reservation;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ReservationApplication {

    public static void main(String[] args) {
        // 서버 시간대를 한국 시간으로 고정 (Docker 기본값 UTC면 결제 마감·만료 시각이 9시간 어긋남)
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Seoul"));
        SpringApplication.run(ReservationApplication.class, args);
    }
}
