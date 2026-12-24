package com.habittracker.habit_tracker.util;

import java.util.List;
import java.util.Optional;

/**
 * The constellations a habit can work towards, smallest first.
 *
 * Every day kept lights one star, so the number of days is also the number of stars.
 * Keep this in step with the frontend's src/sky/data/constellations.json.
 */
public final class Constellations {

    public record Constellation(String name, int days) {}

    public static final List<Constellation> ALL = List.of(
            new Constellation("Crux", 5),
            new Constellation("Triangulum", 7),
            new Constellation("Aries", 10),
            new Constellation("Lyra", 14),
            new Constellation("Cassiopeia", 21),
            new Constellation("Orion", 30),
            new Constellation("Scorpius", 45),
            new Constellation("Hercules", 60),
            new Constellation("Perseus", 90),
            new Constellation("Andromeda", 120),
            new Constellation("Ophiuchus", 150));

    private Constellations() {}

    public static boolean exists(String name) {
        return ALL.stream().anyMatch(c -> c.name().equals(name));
    }

    /** The largest constellation that this many days can form. */
    public static Optional<Constellation> formedBy(int days) {
        return ALL.stream().filter(c -> c.days() <= days).reduce((smaller, larger) -> larger);
    }

    /** The next one after that. */
    public static Optional<Constellation> nextAfter(int days) {
        return ALL.stream().filter(c -> c.days() > days).findFirst();
    }
}
