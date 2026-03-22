export function buildPieOption(rows) {
  return {
    color: ["#ffffff", "#aaaaaa", "#777777", "#444444", "#222222"],
    tooltip: { trigger: "item" },
    legend: {
      bottom: 0,
      textStyle: { color: "#888888", fontSize: 12 },
    },
    series: [
      {
        type: "pie",
        radius: ["46%", "72%"],
        center: ["50%", "42%"],
        label: {
          color: "#ffffff",
          fontSize: 12,
        },
        itemStyle: {
          borderColor: "#050505",
          borderWidth: 2,
        },
        data: rows,
      },
    ],
  };
}

export function buildBarOption(labels, values) {
  return {
    grid: { left: 88, right: 20, top: 16, bottom: 16 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: {
      type: "value",
      axisLabel: { color: "#888888" },
      splitLine: { lineStyle: { color: "#222222" } },
    },
    yAxis: {
      type: "category",
      data: labels,
      axisLabel: {
        color: "#ffffff",
        fontSize: 12,
      },
      axisLine: { lineStyle: { color: "#222222" } },
    },
    series: [
      {
        type: "bar",
        data: values,
        barWidth: 18,
        itemStyle: {
          borderRadius: 0,
          color: "#444444",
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
            color: "#f4d35e",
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
      itemStyle: { color: "#64e6ef" },
      tooltip: { show: false },
      data: [[displayPlaybackTime, playbackPosition.actionValue]],
    });
  }
  if (hasStateMarker) {
    playbackMarkers.push({
      name: "State Now",
      type: "scatter",
      symbolSize: 10,
      itemStyle: { color: "#e25f78" },
      tooltip: { show: false },
      data: [[displayPlaybackTime, playbackPosition.stateValue]],
    });
  }

  return {
    animation: false,
    grid: { left: 46, right: 14, top: 12, bottom: 28 },
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "value",
      axisLabel: {
        color: "#888888",
        fontSize: 10,
        formatter: (value) => value.toFixed(1),
      },
      axisLine: { lineStyle: { color: "#222222" } },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: "#888888", fontSize: 10 },
      splitLine: { lineStyle: { color: "#222222" } },
    },
    series: [
      {
        name: "Action",
        type: "line",
        showSymbol: false,
        lineStyle: { width: 2, color: "#64e6ef" },
        itemStyle: { color: "#64e6ef" },
        data: actionSeries,
      },
      {
        name: "State",
        type: "line",
        showSymbol: false,
        lineStyle: { width: 2, color: "#e25f78" },
        itemStyle: { color: "#e25f78" },
        data: stateSeries,
      },
      ...playbackLineSeries,
      ...playbackMarkers,
    ],
  };
}
