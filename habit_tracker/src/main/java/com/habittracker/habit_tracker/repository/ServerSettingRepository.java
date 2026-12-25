package com.habittracker.habit_tracker.repository;

import com.habittracker.habit_tracker.entity.ServerSetting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ServerSettingRepository extends JpaRepository<ServerSetting, String> {}
