import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export default function ChartCard({ title, subtitle, option }) {
  const domRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    if (!domRef.current) {
      return undefined;
    }

    chartRef.current = echarts.init(domRef.current);

    function handleResize() {
      chartRef.current?.resize();
    }

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current || !option) {
      return;
    }

    chartRef.current.setOption(option, true);
    chartRef.current.resize();
  }, [option]);

  return (
    <section className="content-panel section-card chart-card">
      <header className="section-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </header>
      <div ref={domRef} className="chart" />
    </section>
  );
}
