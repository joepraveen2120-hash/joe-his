package com.joe.his.config;

import com.joe.his.demo.DemoControls;
import com.joe.his.service.lab.LabCatalogue;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** The first start with a test catalogue: fills it with the usual tests, and gives a demo hospital its quality control. Does nothing afterwards. */
@Slf4j
@Component
@Order(1)
@RequiredArgsConstructor
public class LabStart implements ApplicationRunner {

    private final LabCatalogue catalogue;
    private final DemoControls demo;

    @Override
    public void run(ApplicationArguments args) {
        int tests = catalogue.fillWhenEmpty();
        if (tests > 0) log.info("The test catalogue of the laboratory starts with {} tests", tests);
        try {
            if (demo.addWhenMissing()) log.info("The demo laboratory has its quality control now");
        } catch (RuntimeException e) {
            log.warn("The quality control of the demo laboratory could not be made", e);
        }
    }
}
