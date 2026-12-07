package com.reservation.global.config;

import com.reservation.space.entity.Space;
import com.reservation.space.repository.SpaceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 시연용 공간 데이터.
 * spaces 테이블이 비어 있을 때만 화면(App.jsx ROOMS)과 같은 4개 공간을 넣는다. (id 1~4)
 * 요금이 비어 있는 기존 공간에는 기본 요금을 채운다.
 * oneslot.seed.enabled=false 로 끌 수 있다.
 */
@Component
@ConditionalOnProperty(name = "oneslot.seed.enabled", havingValue = "true", matchIfMissing = true)
public class DemoSpaceInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoSpaceInitializer.class);

    private final SpaceRepository spaceRepository;

    public DemoSpaceInitializer(SpaceRepository spaceRepository) {
        this.spaceRepository = spaceRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (spaceRepository.count() == 0) {
            spaceRepository.saveAll(List.of(
                    space("회의실 A", 6, "본관 3층", 12_000),
                    space("크리에이티브 라운지", 12, "신관 5층", 18_000),
                    space("미팅룸 B", 4, "본관 2층", 9_000),
                    space("컨퍼런스 홀", 24, "본관 1층", 30_000)
            ));
            log.info("시연용 공간 4개를 등록했습니다.");
            return;
        }
        for (Space s : spaceRepository.findAll()) {
            if (s.getPricePerHour() == null) {
                s.setPricePerHour(12_000);
            }
        }
    }

    private static Space space(String name, int capacity, String location, int pricePerHour) {
        Space s = new Space();
        s.setName(name);
        s.setCapacity(capacity);
        s.setLocation(location);
        s.setActive(true);
        s.setPricePerHour(pricePerHour);
        return s;
    }
}
