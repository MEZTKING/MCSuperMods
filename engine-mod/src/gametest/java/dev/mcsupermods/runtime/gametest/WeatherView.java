package dev.mcsupermods.runtime.gametest;

/**
 * The server's weather, as the GameTests read it on every version ({@link TestCalls#weather}; ADR 0158 D8, B1395): 26.x
 * keeps it in its own saved data, 1.21.11 in the Overworld's level data. Each call reads the current value.
 */
interface WeatherView {
    boolean isRaining();

    boolean isThundering();

    int getRainTime();

    int getThunderTime();

    int getClearWeatherTime();
}
