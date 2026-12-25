package com.habittracker.habit_tracker.repository;

import com.habittracker.habit_tracker.entity.PushDevice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PushDeviceRepository extends JpaRepository<PushDevice, Long> {

    List<PushDevice> findByUser_Id(Long userId);

    Optional<PushDevice> findByEndpoint(String endpoint);
}
