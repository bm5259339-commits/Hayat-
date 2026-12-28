import * as d3 from 'd3';
import { Activity, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, EmotionCue } from '../types/hayat';

interface EmotionalTrendsChartProps {
  messages: ChatMessage[];
  creatorName: string;
  assistantName: string;
  onQuickLogMood?: (prompt: string) => void;
}

type RoleFilter = 'all' | 'user' | 'assistant';
type TimeRangeFilter = 'all' | '7d' | '24h';

interface EmotionPoint {
  id: string;
  date: Date;
  score: number;
  emotion: EmotionCue;
  role: 'user' | 'assistant';
  text: string;
  engineUsed: ChatMessage['engineUsed'];
}

const EMOTION_META: Record<
  EmotionCue,
  { score: number; color: string; textClass: string; descriptor: string }
> = {
  Inspired: {
    score: 7,
    color: '#34D399',
    textClass: 'text-emerald-400',
    descriptor: 'Energized & creative',
  },
  Grateful: {
    score: 6,
    color: '#10B981',
    textClass: 'text-emerald-500',
    descriptor: 'Deep appreciation & bond',
  },
  Warm: {
    score: 5,
    color: '#2DD4BF',
    textClass: 'text-teal-400',
    descriptor: 'Affectionate & connected',
  },
  Focused: {
    score: 4,
    color: '#38BDF8',
    textClass: 'text-sky-400',
    descriptor: 'Steady & task-aligned',
  },
  Calm: {
    score: 3,
    color: '#94A3B8',
    textClass: 'text-slate-300',
    descriptor: 'Grounded & composed',
  },
  Reflective: {
    score: 2,
    color: '#A78BFA',
    textClass: 'text-violet-400',
    descriptor: 'Thoughtful & inward',
  },
  Tired: {
    score: 1,
    color: '#F59E0B',
    textClass: 'text-amber-400',
    descriptor: 'Low energy · needs rest',
  },
};

const SCORE_TO_EMOTION: Record<number, EmotionCue> = {
  7: 'Inspired',
  6: 'Grateful',
  5: 'Warm',
  4: 'Focused',
  3: 'Calm',
  2: 'Reflective',
  1: 'Tired',
};

export function EmotionalTrendsChart({
  messages,
  creatorName,
  assistantName,
  onQuickLogMood,
}: EmotionalTrendsChartProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('all');
  const [showTrendline, setShowTrendline] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [chartWidth, setChartWidth] = useState(640);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Responsive container measurement via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const next = Math.max(300, Math.floor(el.clientWidth));
      setChartWidth(next);
    };
    updateSize();

    const observer = new ResizeObserver(() => {
      updateSize();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const filteredPoints = useMemo<EmotionPoint[]>(() => {
    const nowMs = Date.now();
    const cutoffMs =
      timeRange === '24h'
        ? nowMs - 24 * 60 * 60 * 1000
        : timeRange === '7d'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : 0;

    return messages
      .filter((msg) => {
        if (roleFilter !== 'all' && msg.role !== roleFilter) return false;
        const ts = new Date(msg.timestamp).getTime();
        if (Number.isNaN(ts)) return false;
        if (cutoffMs > 0 && ts < cutoffMs) return false;
        return true;
      })
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .map((msg) => {
        const emotion: EmotionCue =
          msg.detectedEmotion && EMOTION_META[msg.detectedEmotion]
            ? msg.detectedEmotion
            : 'Warm';
        return {
          id: msg.id,
          date: new Date(msg.timestamp),
          score: EMOTION_META[emotion].score,
          emotion,
          role: msg.role,
          text: msg.text,
          engineUsed: msg.engineUsed,
        };
      });
  }, [messages, roleFilter, timeRange]);

  const summary = useMemo(() => {
    if (filteredPoints.length === 0) {
      return {
        dominant: null as EmotionCue | null,
        latest: null as EmotionPoint | null,
        avgScore: 0,
      };
    }

    const counts = new Map<EmotionCue, number>();
    let totalScore = 0;
    for (const pt of filteredPoints) {
      counts.set(pt.emotion, (counts.get(pt.emotion) ?? 0) + 1);
      totalScore += pt.score;
    }

    let dominant: EmotionCue = filteredPoints[0].emotion;
    let bestCount = -1;
    for (const [emo, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        dominant = emo;
      }
    }

    return {
      dominant,
      latest: filteredPoints[filteredPoints.length - 1],
      avgScore: totalScore / filteredPoints.length,
    };
  }, [filteredPoints]);

  const activePoint = useMemo(() => {
    if (filteredPoints.length === 0) return null;
    if (hoveredId) {
      const found = filteredPoints.find((p) => p.id === hoveredId);
      if (found) return found;
    }
    return filteredPoints[filteredPoints.length - 1];
  }, [filteredPoints, hoveredId]);

  // Render D3 chart cleanly whenever points or width change
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (filteredPoints.length === 0) return;

    const height = 256;
    const margin = { top: 18, right: 18, bottom: 28, left: 82 };
    const innerWidth = Math.max(120, chartWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const defs = svg.append('defs');
    const areaGradient = defs
      .append('linearGradient')
      .attr('id', 'hayat-emotion-area-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    areaGradient.append('stop').attr('offset', '0%').attr('stop-color', '#10B981').attr('stop-opacity', 0.24);
    areaGradient.append('stop').attr('offset', '100%').attr('stop-color', '#10B981').attr('stop-opacity', 0.0);

    const g = svg
      .attr('viewBox', `0 0 ${chartWidth} ${height}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const rawExtent = d3.extent(filteredPoints, (d) => d.date) as [Date, Date];
    let minTime = rawExtent[0].getTime();
    let maxTime = rawExtent[1].getTime();

    if (minTime === maxTime) {
      minTime -= 30 * 60 * 1000;
      maxTime += 30 * 60 * 1000;
    } else {
      const pad = Math.max(5 * 60 * 1000, Math.round((maxTime - minTime) * 0.05));
      minTime -= pad;
      maxTime += pad;
    }

    const xScale = d3.scaleTime().domain([new Date(minTime), new Date(maxTime)]).range([0, innerWidth]);
    const yScale = d3.scaleLinear().domain([0.6, 7.4]).range([innerHeight, 0]);

    // Horizontal emotion band gridlines & Y-axis labels
    const yAxis = d3
      .axisLeft(yScale)
      .tickValues([1, 2, 3, 4, 5, 6, 7])
      .tickFormat((d) => SCORE_TO_EMOTION[Number(d)] ?? '')
      .tickSize(-innerWidth)
      .tickPadding(10);

    const yAxisGroup = g.append('g').call(yAxis);
    yAxisGroup.select('.domain').remove();
    yAxisGroup
      .selectAll('.tick line')
      .attr('stroke', '#1E293B')
      .attr('stroke-dasharray', '3 3')
      .attr('stroke-opacity', 0.85);
    yAxisGroup
      .selectAll('.tick text')
      .attr('fill', (d) => {
        const emo = SCORE_TO_EMOTION[Number(d)];
        return emo ? EMOTION_META[emo].color : '#94A3B8';
      })
      .attr('font-size', '11px')
      .attr('font-weight', '500');

    // Bottom time axis
    const spanHours = (maxTime - minTime) / (1000 * 60 * 60);
    const tickFormatter =
      spanHours <= 24 ? d3.timeFormat('%H:%M') : d3.timeFormat('%b %d, %H:%M');
    const tickCount = Math.min(6, Math.max(3, Math.floor(innerWidth / 115)));

    const xAxis = d3
      .axisBottom(xScale)
      .ticks(tickCount)
      .tickFormat((d) => tickFormatter(d as Date))
      .tickSize(4)
      .tickPadding(8);

    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);
    xAxisGroup.select('.domain').attr('stroke', '#334155');
    xAxisGroup.selectAll('.tick line').attr('stroke', '#334155');
    xAxisGroup
      .selectAll('.tick text')
      .attr('fill', '#64748B')
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace');

    // Area under emotional curve
    if (filteredPoints.length > 1) {
      const areaGen = d3
        .area<EmotionPoint>()
        .x((d) => xScale(d.date))
        .y0(innerHeight)
        .y1((d) => yScale(d.score))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(filteredPoints)
        .attr('fill', 'url(#hayat-emotion-area-gradient)')
        .attr('d', areaGen);

      // Primary line path
      const lineGen = d3
        .line<EmotionPoint>()
        .x((d) => xScale(d.date))
        .y((d) => yScale(d.score))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(filteredPoints)
        .attr('fill', 'none')
        .attr('stroke', '#10B981')
        .attr('stroke-width', 2.25)
        .attr('stroke-linecap', 'round')
        .attr('d', lineGen);

      // Smoothed 3-point rolling average trendline
      if (showTrendline && filteredPoints.length >= 3) {
        const trendData = filteredPoints.map((pt, idx, arr) => {
          const start = Math.max(0, idx - 2);
          const windowSlice = arr.slice(start, idx + 1);
          const avg = d3.mean(windowSlice, (w) => w.score) ?? pt.score;
          return { date: pt.date, score: avg };
        });

        const trendLineGen = d3
          .line<{ date: Date; score: number }>()
          .x((d) => xScale(d.date))
          .y((d) => yScale(d.score))
          .curve(d3.curveBasis);

        g.append('path')
          .datum(trendData)
          .attr('fill', 'none')
          .attr('stroke', '#38BDF8')
          .attr('stroke-width', 1.5)
          .attr('stroke-dasharray', '4 4')
          .attr('stroke-opacity', 0.75)
          .attr('d', trendLineGen);
      }
    }

    // Crosshair vertical guide (updated cleanly via D3)
    const crosshairLine = g
      .append('line')
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', '#475569')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2 2')
      .attr('opacity', 0);

    const activeHalo = g
      .append('circle')
      .attr('r', 8)
      .attr('fill', 'none')
      .attr('stroke', '#E2E8F0')
      .attr('stroke-width', 1.5)
      .attr('opacity', 0);

    // Individual message emotion nodes
    const nodes = g
      .append('g')
      .selectAll('circle')
      .data(filteredPoints)
      .join('circle')
      .attr('cx', (d) => xScale(d.date))
      .attr('cy', (d) => yScale(d.score))
      .attr('r', (d) => (d.id === hoveredId ? 5.5 : 4.25))
      .attr('fill', (d) => (d.role === 'user' ? EMOTION_META[d.emotion].color : '#0F1520'))
      .attr('stroke', (d) => EMOTION_META[d.emotion].color)
      .attr('stroke-width', (d) => (d.role === 'user' ? 1.5 : 2.25));

    const highlightPoint = (pt: EmotionPoint | null) => {
      if (!pt) {
        crosshairLine.attr('opacity', 0);
        activeHalo.attr('opacity', 0);
        return;
      }
      const cx = xScale(pt.date);
      const cy = yScale(pt.score);
      crosshairLine.attr('x1', cx).attr('x2', cx).attr('opacity', 0.85);
      activeHalo
        .attr('cx', cx)
        .attr('cy', cy)
        .attr('stroke', EMOTION_META[pt.emotion].color)
        .attr('opacity', 0.9);
      nodes.attr('r', (d) => (d.id === pt.id ? 6 : 4.25));
    };

    if (activePoint) {
      highlightPoint(activePoint);
    }

    // Full-plot interactive pointer overlay
    g.append('rect')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .attr('class', 'cursor-crosshair')
      .on('mousemove click', (event: MouseEvent) => {
        const [mx] = d3.pointer(event);
        const idx = d3.leastIndex(filteredPoints, (d) => Math.abs(xScale(d.date) - mx));
        if (idx !== undefined && filteredPoints[idx]) {
          const nearest = filteredPoints[idx];
          highlightPoint(nearest);
          setHoveredId(nearest.id);
        }
      })
      .on('mouseleave', () => {
        setHoveredId(null);
      });
  }, [filteredPoints, chartWidth, showTrendline, hoveredId, activePoint]);

  const activeMeta = activePoint ? EMOTION_META[activePoint.emotion] : null;

  return (
    <section
      aria-label="Emotional trends over time"
      className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6"
    >
      {/* Header & Interactive Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Emotional Timeline · D3.js Interactive Trajectory</span>
          </div>
          <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
            Emotional Trends Over Time
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Tracks detected emotional cues across encrypted historical chat messages. Solid points ={' '}
            {creatorName} · Ring points = {assistantName}.
          </p>
        </div>

        {/* Segmented Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Filter chart by speaker"
            className="inline-flex rounded-lg border border-slate-800 bg-[#090D14] p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All Turns' },
                { id: 'user', label: creatorName },
                { id: 'assistant', label: assistantName },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setHoveredId(null);
                  setRoleFilter(opt.id);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  roleFilter === opt.id
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter chart by time range"
            className="inline-flex rounded-lg border border-slate-800 bg-[#090D14] p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: '7d', label: '7d' },
                { id: '24h', label: '24h' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setHoveredId(null);
                  setTimeRange(opt.id);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  timeRange === opt.id
                    ? 'bg-slate-200 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowTrendline((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              showTrendline
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                : 'border-slate-800 bg-[#090D14] text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp className="h-3 w-3" aria-hidden="true" />
            <span>Rolling Trend</span>
          </button>
        </div>
      </div>

      {/* Quantitative Summary Strip (Tabular Numerals, No Nested Cards) */}
      <div className="mt-4 grid grid-cols-3 gap-4 border-y border-slate-800/80 py-3 text-xs tabular-nums">
        <div>
          <div className="text-slate-400">Tracked Messages</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
            {filteredPoints.length}
          </div>
        </div>
        <div>
          <div className="text-slate-400">Dominant State</div>
          <div
            className={`mt-0.5 text-sm font-semibold ${
              summary.dominant ? EMOTION_META[summary.dominant].textClass : 'text-slate-400'
            }`}
          >
            {summary.dominant ?? '—'}
          </div>
        </div>
        <div>
          <div className="text-slate-400">Latest Detected</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold">
            <span
              className={
                summary.latest ? EMOTION_META[summary.latest.emotion].textClass : 'text-slate-400'
              }
            >
              {summary.latest ? summary.latest.emotion : '—'}
            </span>
            {summary.latest && (
              <span className="font-mono text-[11px] font-normal text-slate-500">
                {summary.latest.date.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* D3 Chart Canvas or Empty State */}
      <div ref={containerRef} className="mt-4 w-full">
        {filteredPoints.length === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#090D14] px-6 text-center">
            <p className="text-sm font-medium text-slate-300">
              No emotional messages match this filter window.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Switch back to All Turns or log a quick emotional check-in to plot your trend.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRoleFilter('all');
                  setTimeRange('all');
                }}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Reset Filters
              </button>
              {onQuickLogMood && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickLogMood('Main aaj kaafi inspired aur grateful feel kar raha hoon.')
                  }
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Log Mood Check-In
                </button>
              )}
            </div>
          </div>
        ) : (
          <svg
            ref={svgRef}
            className="h-64 w-full select-none overflow-visible"
            role="img"
            aria-label="D3 line chart of detected emotional trends over time"
          />
        )}
      </div>

      {/* Hover / Selected Message Readout Bar */}
      {activePoint && activeMeta && (
        <div className="mt-3 flex flex-col gap-1.5 border-t border-slate-800/80 pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`font-semibold shrink-0 ${activeMeta.textClass}`}>
              {activePoint.emotion}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-300 shrink-0">
              {activePoint.role === 'user' ? creatorName : assistantName}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400 truncate max-w-md">{activePoint.text}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
            <span>{activePoint.engineUsed === 'local-edge' ? 'Local Edge' : 'Gemini Neural'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activePoint.date.toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
