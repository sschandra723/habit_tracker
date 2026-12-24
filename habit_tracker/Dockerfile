# Build with the full JDK
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY . .
RUN chmod +x mvnw
RUN ./mvnw clean package -Dmaven.test.skip=true

# Run on the smaller JRE
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/habit_tracker-0.0.1-SNAPSHOT.jar app.jar

EXPOSE 8080

# Tuned for a small free-tier machine: start sooner, and leave room in memory outside the heap
CMD ["java", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
