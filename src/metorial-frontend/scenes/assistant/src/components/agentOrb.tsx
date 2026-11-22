import React, { useEffect, useRef, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';

export type AgentOrbVariant = 'nebula' | 'constellation';

export type AgentOrbState = 'idle' | 'working' | 'listening';

export type AgentOrbPalette = [string, string, string];

export let agentOrbPalettes: Record<string, AgentOrbPalette> = {
  test: ['#7c5cff', '#00b8ff', '#ff5ca8'],
  explorer: ['#0090ff', '#00d1b2', '#6a5cff'],
  skills: ['#ff6a3d', '#ff3d8b', '#ffb224']
};

let defaultPalette = agentOrbPalettes.test!;

let constellationPointCount = 140;
let constellationSmallPointCount = 60;
let constellationTilt = 0.45;

let constellationSpeeds: Record<AgentOrbState, number> = {
  idle: 0.5,
  working: 1.8,
  listening: 0.35
};

export let getAgentOrbPalette = (assistantSlug: string | null | undefined) =>
  (assistantSlug && agentOrbPalettes[assistantSlug]) || defaultPalette;

let rotate = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

let rotateReverse = keyframes`
  to {
    transform: rotate(-360deg);
  }
`;

let breathe = keyframes`
  50% {
    transform: scale(0.86);
  }
`;

let Root = styled.span<{ $state: AgentOrbState }>`
  --speed: ${p => (p.$state == 'working' ? 0.45 : 1)};

  position: relative;
  display: inline-block;
  flex: none;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  isolation: isolate;
  vertical-align: middle;

  ${p =>
    p.$state == 'listening' &&
    css`
      animation: ${breathe} 2.6s ease-in-out infinite var(--phase);
    `}

  @media (prefers-reduced-motion: reduce) {
    &,
    & * {
      animation-play-state: paused !important;
    }
  }
`;

let NebulaRoot = styled(Root)`
  overflow: hidden;
  background: radial-gradient(circle at 50% 55%, #1b1430, #050507 72%);
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.06),
    0 1px 3px rgba(0, 0, 0, 0.18);
`;

let NebulaBlob = styled.i<{ $state: AgentOrbState }>`
  position: absolute;
  inset: -12%;
  display: block;
  border-radius: 50%;
  mix-blend-mode: screen;
  pointer-events: none;
  filter: ${p =>
    p.$state == 'working'
      ? 'blur(calc(var(--size) * 0.1)) saturate(1.3)'
      : 'blur(calc(var(--size) * 0.13))'};
  transition: filter 0.4s ease;

  &:nth-child(1) {
    background: radial-gradient(circle at 28% 34%, var(--orb-1) 0 20%, transparent 56%);
    animation: ${rotate} calc(6s * var(--speed)) linear infinite var(--phase);
  }

  &:nth-child(2) {
    background: radial-gradient(circle at 72% 40%, var(--orb-2) 0 20%, transparent 56%);
    animation: ${rotateReverse} calc(8s * var(--speed)) linear infinite var(--phase);
  }

  &:nth-child(3) {
    background: radial-gradient(circle at 48% 76%, var(--orb-3) 0 20%, transparent 56%);
    animation: ${rotate} calc(11s * var(--speed)) linear infinite var(--phase);
  }
`;

let Gloss = styled.i`
  position: absolute;
  inset: 0;
  z-index: 3;
  display: block;
  border-radius: 50%;
  background: radial-gradient(circle at 32% 24%, rgba(255, 255, 255, 0.6), transparent 34%);
  pointer-events: none;
`;

let Canvas = styled.canvas`
  display: block;
  width: 100%;
  height: 100%;
`;

let constellationPoints = Array.from({ length: constellationPointCount }, (_, i) => {
  let y = 1 - (i / (constellationPointCount - 1)) * 2;
  let radius = Math.sqrt(1 - y * y);
  let theta = i * Math.PI * (3 - Math.sqrt(5));

  return [Math.cos(theta) * radius, y, Math.sin(theta) * radius] as const;
});

let usePhaseOffset = () => {
  let [phase] = useState(() => `-${(performance.now() / 1000).toFixed(3)}s`);
  return phase;
};

let prefersReducedMotion = () =>
  typeof window != 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let drawConstellation = (d: {
  ctx: CanvasRenderingContext2D;
  pixelSize: number;
  rotation: number;
  pulse: number;
  palette: AgentOrbPalette;
}) => {
  let { ctx, pixelSize } = d;
  let radius = pixelSize * 0.42 * d.pulse;
  let count = pixelSize < 50 ? constellationSmallPointCount : constellationPointCount;
  let cos = Math.cos(d.rotation);
  let sin = Math.sin(d.rotation);

  ctx.clearRect(0, 0, pixelSize, pixelSize);

  for (let i = 0; i < count; i++) {
    let [x, y, z] = constellationPoints[Math.floor((i * constellationPointCount) / count)]!;
    let rotatedX = x * cos + z * sin;
    let rotatedZ = -x * sin + z * cos;
    let tiltedY = y * Math.cos(constellationTilt) - rotatedZ * Math.sin(constellationTilt);
    let depth =
      (y * Math.sin(constellationTilt) + rotatedZ * Math.cos(constellationTilt) + 1) / 2;

    ctx.globalAlpha = 0.2 + depth * 0.8;
    ctx.fillStyle = depth > 0.5 ? d.palette[0] : d.palette[1];
    ctx.beginPath();
    ctx.arc(
      pixelSize / 2 + rotatedX * radius,
      pixelSize / 2 + tiltedY * radius,
      Math.max(0.7, pixelSize * 0.018) * (0.5 + depth),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.globalAlpha = 1;
};

let ConstellationOrb = (p: {
  size: number;
  state: AgentOrbState;
  palette: AgentOrbPalette;
  style: React.CSSProperties;
  className?: string;
}) => {
  let canvasRef = useRef<HTMLCanvasElement>(null);
  let stateRef = useRef(p.state);
  let paletteRef = useRef(p.palette);
  stateRef.current = p.state;
  paletteRef.current = p.palette;

  useEffect(() => {
    let canvas = canvasRef.current;
    let ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let pixelSize = Math.round(p.size * (window.devicePixelRatio || 1));
    canvas.width = pixelSize;
    canvas.height = pixelSize;

    let rotation = performance.now() / 2000;
    let speed = constellationSpeeds[stateRef.current];
    let lastFrame = performance.now();
    let frame = 0;

    let render = (now: number) => {
      let elapsed = Math.min((now - lastFrame) / 1000, 0.1);
      lastFrame = now;

      let state = stateRef.current;
      speed += (constellationSpeeds[state] - speed) * Math.min(elapsed * 4, 1);
      rotation += elapsed * speed;

      let pulse =
        state == 'working'
          ? 1 + Math.sin(now / 160) * 0.04
          : state == 'listening'
            ? 0.9 + Math.sin(now / 420) * 0.08
            : 1;

      drawConstellation({ ctx, pixelSize, rotation, pulse, palette: paletteRef.current });

      if (!prefersReducedMotion()) frame = requestAnimationFrame(render);
    };

    render(lastFrame);

    return () => cancelAnimationFrame(frame);
  }, [p.size]);

  return (
    <Root $state="idle" style={p.style} className={p.className} aria-hidden="true">
      <Canvas ref={canvasRef} />
    </Root>
  );
};

export let AgentOrb = (p: {
  variant?: AgentOrbVariant;
  state?: AgentOrbState;
  size?: number;
  palette?: AgentOrbPalette;
  assistantSlug?: string | null;
  className?: string;
}) => {
  let phase = usePhaseOffset();
  let variant = p.variant ?? 'nebula';
  let state = p.state ?? 'idle';
  let size = p.size ?? 20;
  let palette = p.palette ?? getAgentOrbPalette(p.assistantSlug);

  let style = {
    '--size': `${size}px`,
    '--phase': phase,
    '--orb-1': palette[0],
    '--orb-2': palette[1],
    '--orb-3': palette[2]
  } as React.CSSProperties;

  if (variant == 'constellation') {
    return (
      <ConstellationOrb
        size={size}
        state={state}
        palette={palette}
        style={style}
        className={p.className}
      />
    );
  }

  return (
    <NebulaRoot $state={state} style={style} className={p.className} aria-hidden="true">
      <NebulaBlob $state={state} />
      <NebulaBlob $state={state} />
      <NebulaBlob $state={state} />
      <Gloss />
    </NebulaRoot>
  );
};
