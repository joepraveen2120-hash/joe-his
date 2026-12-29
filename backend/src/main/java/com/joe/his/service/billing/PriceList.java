package com.joe.his.service.billing;

import com.joe.his.entity.master.Service;
import com.joe.his.entity.radiology.RadiologyProcedure;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Services and Radiology Procedure masters, looked up by name. */
class PriceList {

    private final Map<String, Service> services = new HashMap<>();
    private final Map<String, RadiologyProcedure> radiology = new HashMap<>();

    PriceList(List<Service> serviceMaster, List<RadiologyProcedure> radiologyMaster) {
        serviceMaster.stream().filter(s -> "ACTIVE".equals(s.getStatus()))
                .forEach(s -> services.putIfAbsent(key(s.getServiceName()), s));
        radiologyMaster.forEach(p -> radiology.putIfAbsent(key(p.getProcedureName()), p));
    }

    Optional<Service> service(String name) { return Optional.ofNullable(services.get(key(name))); }

    Optional<RadiologyProcedure> radiology(String name) { return Optional.ofNullable(radiology.get(key(name))); }

    private static String key(String name) {
        return name == null ? "" : name.trim().replaceAll("\\s+", " ").toLowerCase();
    }
}
