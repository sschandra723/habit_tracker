package com.habittracker.habit_tracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;

/** Something the server made up once and has to remember, such as the keys it signs notifications with. */
@Entity
@Table(name = "server_settings")
@Getter
public class ServerSetting {

    @Id
    @Column(length = 60)
    private String name;

    @Column(name = "content", nullable = false, length = 2000)
    private String value;

    protected ServerSetting() {} // for JPA

    public ServerSetting(String name, String value) {
        this.name = name;
        this.value = value;
    }
}
