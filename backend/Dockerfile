# Imagen del backend para Render (u otro hosting con Docker).
# Etapa 1: compilar el .jar con Maven y Java 21
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q -DskipTests package

# Etapa 2: ejecutar solo con el JRE (imagen más liviana)
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 1001 app
COPY --from=build /app/target/gestor-ventas-backend-*.jar app.jar
USER app

# Render asigna el puerto en la variable PORT (application.yml usa ${PORT:8080})
EXPOSE 8080
# Limita la memoria al 75 % del contenedor (el plan gratuito tiene 512 MB)
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC"
ENTRYPOINT ["java", "-jar", "app.jar"]
