package com.joe.his.repository;

import com.joe.his.entity.master.DoctorSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DoctorScheduleRepository extends JpaRepository<DoctorSchedule, Long> {
    List<DoctorSchedule> findByStatusOrderById(String status);
    List<DoctorSchedule> findByDoctorIdAndStatusOrderById(Long doctorId, String status);
}
