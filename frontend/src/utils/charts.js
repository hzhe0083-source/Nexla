const ENERGY_COLORS = ["#58e8ff", "#9bff62", "#ffd666", "#6b8cff", "#ff84d2"];

function buildTooltip() {
  return {
    trigger: "item",
    backgroundColor: "rgba(8, 12, 18, 0.94)",
    borderColor: "rgba(88, 232, 255, 0.18)",
    borderWidth: 1,
    textStyle: { color: "#e8fbff", fontSize: 12 },
  };
}

export function buildPieOption(rows) {
  return {
    color: ENERGY_COLORS,
    tooltip: buildTooltip(),
    legend: {
      bottom: 0,
      textStyle: { color: "#97afc2", fontSize: 12 },
    },
    series: [
      {
        type: "pie",
        radius: ["46%", "72%"],
        center: ["50%", "42%"],
        label: {
          color: "#effcff",
          fontSize: 12,
        },
        itemStyle: {
          borderColor: "#0a1016",
          borderWidth: 2,
          shadowBlur: 18,
          shadowColor: "rgba(88, 232, 255, 0.08)",
        },
        data: rows,
      },
    ],
  };
}

export function buildBarOption(labels, values) {
  return {
    grid: { left: 88, right: 20, top: 16, bottom: 16 },
    tooltip: { ...buildTooltip(), trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: {
      type: "value",
      axisLabel: { color: "#97afc2" },
      axisLine: { lineStyle: { color: "rgba(88, 232, 255, 0.12)" } },
      splitLine: { lineStyle: { color: "rgba(88, 232, 255, 0.08)" } },
    },
    yAxis: {
      type: "category",
      data: labels,
      axisLabel: {
        color: "#effcff",
        fontSize: 12,
      },
      axisLine: { lineStyle: { color: "rgba(88, 232, 255, 0.12)" } },
    },
    series: [
      {
        type: "bar",
        data: values,
        barWidth: 18,
        itemStyle: {
          borderRadius: 6,
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 1,
            y2: 0,
            colorStops: [
              { offset: 0, color: "#46dfff" },
              { offset: 0.64, color: "#7bf7df" },
              { offset: 1, color: "#9bff62" },
            ],
          },
          shadowBlur: 16,
          shadowColor: "rgba(88, 232, 255, 0.18)",
        },
      },
    ],
  };
}

function zipLinePoints(xValues, yValues) {
  return xValues.map((xValue, index) => [xValue, yValues[index] ?? null]);
}

export function buildJointComparisonOption(
  xValues,
  actionValues,
  stateValues,
  playbackPosition = null,
) {
  const actionSeries = zipLinePoints(xValues, actionValues);
  const stateSeries = zipLinePoints(xValues, stateValues);
  const minX = xValues.length ? Math.min(...xValues) : 0;
  const maxX = xValues.length ? Math.max(...xValues) : 1;
  const numericValues = [...actionValues, ...stateValues].filter(
    (value) => value !== null && value !== undefined,
  );
  const minValue = numericValues.length ? Math.min(...numericValues) : 0;
  const maxValue = numericValues.length ? Math.max(...numericValues) : 1;
  const hasPlaybackLine =
    playbackPosition &&
    playbackPosition.time !== null &&
    playbackPosition.time !== undefined &&
    Number.isFinite(playbackPosition.time);
  const displayPlaybackTime = hasPlaybackLine
    ? Math.max(minX, Math.min(playbackPosition.time, maxX))
    : null;
  const hasActionMarker =
    hasPlaybackLine &&
    playbackPosition.actionValue !== null &&
    playbackPosition.actionValue !== undefined;
  const hasStateMarker =
    hasPlaybackLine &&
    playbackPosition.stateValue !== null &&
    playbackPosition.stateValue !== undefined;
  const lineMinY = minValue !== maxValue ? minValue : minValue - 0.5;
  const lineMaxY = minValue !== maxValue ? maxValue : maxValue + 0.5;
  const playbackLineSeries = hasPlaybackLine
    ? [
        {
          name: "Playback",
          type: "line",
          silent: true,
          showSymbol: false,
          lineStyle: {
            color: "#ffd666",
            width: 1.5,
            type: "dashed",
          },
          tooltip: { show: false },
          data: [
            [displayPlaybackTime, lineMinY],
            [displayPlaybackTime, lineMaxY],
          ],
        },
      ]
    : [];
  const playbackMarkers = [];
  if (hasActionMarker) {
    playbackMarkers.push({
      name: "Action Now",
      type: "scatter",
      symbolSize: 10,
      itemStyle: { color: "#58e8ff" },
      tooltip: { show: false },
      data: [[displayPlaybackTime, playbackPosition.actionValue]],
    });
  }
  if (hasStateMarker) {
    playbackMarkers.push({
      name: "State Now",
      type: "scatter",
      symbolSize: 10,
      itemStyle: { color: "#9bff62" },
      tooltip: { show: false },
      data: [[displayPlaybackTime, playbackPosition.stateValue]],
    });
  }

  return {
    animation: false,
    grid: { left: 46, right: 14, top: 12, bottom: 28 },
    tooltip: { ...buildTooltip(), trigger: "axis" },
    xAxis: {
      type: "value",
      axisLabel: {
        color: "#97afc2",
        fontSize: 10,
        formatter: (value) => value.toFixed(1),
      },
      axisLine: { lineStyle: { color: "rgba(88, 232, 255, 0.12)" } },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: "#97afc2", fontSize: 10 },
      splitLine: { lineStyle: { color: "rgba(88, 232, 255, 0.08)" } },
    },
    series: [
      {
        name: "Action",
        type: "line",
        showSymbol: false,
        lineStyle: { width: 2, color: "#58e8ff" },
        itemStyle: { color: "#58e8ff" },
        data: actionSeries,
      },
      {
        name: "State",
        type: "line",
        showSymbol: false,
        lineStyle: { width: 2, color: "#9bff62" },
        itemStyle: { color: "#9bff62" },
        data: stateSeries,
      },
      ...playbackLineSeries,
      ...playbackMarkers,
    ],
  };
}
