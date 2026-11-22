import { theme } from '@metorial/ui';
import { RiArrowRightSLine } from '@remixicon/react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { Collapse, ease, fadeUp } from '../primitives';
import { plural, type StateItemOf, type TurnStatus } from '../transcript/grouping';

type Todo = StateItemOf<'todos'>['todos'][number];

let ringCircumference = 43.98;

let spin = keyframes`
  to { transform: rotate(360deg); }
`;

let pop = keyframes`
  0% { transform: scale(0.82); }
  55% { transform: scale(1.12); }
  100% { transform: scale(1); }
`;

let TrayRoot = styled.div`
  margin: 0 calc(12px - var(--bleed));
  border: 1px solid ${theme.colors.gray350};
  border-bottom: 0;
  border-radius: 12px 12px 0 0;
  background: ${theme.colors.gray100};
  overflow: hidden;
`;

let TrayHead = styled.button`
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  height: 36px;
  padding: 0 10px 0 12px;
  font: inherit;
  font-size: 13px;
  border: 0;
  background: none;
  cursor: pointer;
  text-align: left;
  color: ${theme.colors.foreground};
`;

let TrayChevron = styled(RiArrowRightSLine)<{ $open: boolean }>`
  width: 15px;
  height: 15px;
  flex: none;
  color: ${theme.colors.gray550};
  transform: rotate(${p => (p.$open ? -90 : 90)}deg);
  transition: transform 0.2s ${ease};

  ${TrayHead}:hover & {
    color: ${theme.colors.gray800};
  }
`;

let Ring = styled.svg<{ $done: boolean }>`
  width: 16px;
  height: 16px;
  flex: none;

  circle:last-child {
    stroke: ${p => (p.$done ? theme.colors.green900 : theme.colors.gray900)};
    transition:
      stroke-dashoffset 0.6s ${ease},
      stroke 0.4s;
  }
`;

let TrayTitle = styled.span`
  font-weight: 500;
  white-space: nowrap;
`;

let TrayCurrent = styled.span<{ $hidden: boolean }>`
  color: ${theme.colors.gray650};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex: 1;
  opacity: ${p => (p.$hidden ? 0 : 1)};
  transition: opacity 0.2s;

  &:not(:empty)::before {
    content: '·';
    margin-right: 8px;
    color: ${theme.colors.gray500};
  }
`;

let TrayTag = styled.span`
  font-size: 11px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
`;

let TrayList = styled.div`
  padding: 0 6px 8px;
  max-height: 196px;
  overflow: auto;
`;

let TodoBox = styled.span`
  position: relative;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  border-radius: 50%;
  border: 1.5px solid ${theme.colors.gray500};
  flex: none;
  display: grid;
  place-items: center;
  transition:
    background 0.28s ease,
    border-color 0.28s ease;

  svg {
    width: 10px;
    height: 10px;
  }

  path {
    fill: none;
    stroke: white;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 14;
    stroke-dashoffset: 14;
    transition: stroke-dashoffset 0.32s ${ease} 0.12s;
  }
`;

let SpinnerWrap = styled.span<{ $paused: boolean }>`
  position: absolute;
  inset: -1.5px;
  animation: ${spin} 0.9s linear infinite;
  animation-play-state: ${p => (p.$paused ? 'paused' : 'running')};
`;

let SpinnerArc = styled.span`
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px solid transparent;
  border-top-color: ${theme.colors.gray900};
  border-right-color: ${theme.colors.gray900};
  opacity: 0;
  transform: scale(0.5);
  transition:
    opacity 0.3s ease,
    transform 0.4s ${ease};
`;

let TodoText = styled.span`
  transition: color 0.3s ease;
  color: ${theme.colors.gray750};

  span {
    background: linear-gradient(${theme.colors.gray500}, ${theme.colors.gray500}) no-repeat 0
      58% / 0% 1px;
    transition: background-size 0.4s ${ease} 0.1s;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
`;

let TodoRow = styled.div<{ $status: Todo['status']; $pop: boolean; $enter: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 4px 6px;
  font-size: 13px;
  line-height: 1.45;
  border-radius: 6px;

  ${p =>
    p.$enter &&
    css`
      animation: ${fadeUp} 0.3s ${ease} both;
    `}

  ${p =>
    p.$pop &&
    css`
      ${TodoBox} {
        animation: ${pop} 0.42s ${ease};
      }
    `}

  ${p =>
    p.$status == 'in_progress' &&
    css`
      ${TodoBox} {
        border-color: ${theme.colors.gray300};
      }
      ${SpinnerArc} {
        opacity: 1;
        transform: scale(1);
      }
      ${TodoText} {
        color: ${theme.colors.foreground};
      }
    `}

  ${p =>
    p.$status == 'completed' &&
    css`
      ${TodoBox} {
        background: ${theme.colors.gray900};
        border-color: ${theme.colors.gray900};
      }
      path {
        stroke-dashoffset: 0;
      }
      ${TodoText} {
        color: ${theme.colors.gray600};
      }
      ${TodoText} span {
        background-size: 100% 1px;
      }
    `}

  ${p =>
    p.$status == 'cancelled' &&
    css`
      ${TodoBox} {
        border-style: dashed;
      }
      ${TodoText} {
        color: ${theme.colors.gray550};
      }
      ${TodoText} span {
        background-size: 100% 1px;
      }
    `}
`;

let TodoItem = (p: { todo: Todo; paused: boolean; isNew: boolean; popped: boolean }) => {
  let ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (p.todo.status != 'in_progress') return;
    let element = ref.current;
    let list = element?.parentElement;
    if (!element || !list) return;

    let outOfView =
      element.offsetTop < list.scrollTop ||
      element.offsetTop + element.offsetHeight > list.scrollTop + list.clientHeight;
    if (outOfView) list.scrollTo({ top: element.offsetTop - 40, behavior: 'smooth' });
  }, [p.todo.status]);

  return (
    <TodoRow ref={ref} $status={p.todo.status} $pop={p.popped} $enter={p.isNew}>
      <TodoBox>
        <SpinnerWrap $paused={p.paused}>
          <SpinnerArc />
        </SpinnerWrap>
        <svg viewBox="0 0 12 12">
          <path d="M2.6 6.4 5 8.7 9.4 3.7" />
        </svg>
      </TodoBox>
      <TodoText>
        <span>{p.todo.content}</span>
      </TodoText>
    </TodoRow>
  );
};

let useTodoTransitions = (todos: Todo[]) => {
  let previous = useRef<Map<string, Todo['status']> | null>(null);
  let [popped, setPopped] = useState<Set<string>>(new Set());
  let [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => {
    let before = previous.current;
    previous.current = new Map(todos.map(todo => [todo.id, todo.status]));
    if (!before) return;

    let nextPopped = new Set<string>();
    let nextFresh = new Set<string>();

    for (let todo of todos) {
      let status = before.get(todo.id);
      if (status === undefined) nextFresh.add(todo.id);
      else if (status != todo.status && todo.status == 'completed') nextPopped.add(todo.id);
    }

    if (nextFresh.size) setFresh(nextFresh);
    if (!nextPopped.size) return;

    setPopped(nextPopped);
    let timeout = window.setTimeout(() => setPopped(new Set()), 460);
    return () => window.clearTimeout(timeout);
  }, [todos]);

  return { popped, fresh };
};

export let TodoTray = (p: {
  todos: Todo[];
  turnId: string | null;
  turnStatus: TurnStatus | null;
  asking: boolean;
}) => {
  let [override, setOverride] = useState<{ turnId: string | null; open: boolean } | null>(
    null
  );
  let { popped, fresh } = useTodoTransitions(p.todos);

  let total = p.todos.length;
  let done = p.todos.filter(todo => todo.status == 'completed').length;
  let allDone = p.todos.every(
    todo => todo.status == 'completed' || todo.status == 'cancelled'
  );
  let current = p.todos.find(todo => todo.status == 'in_progress');
  let running = p.turnStatus == 'running';
  let paused = !allDone && !!p.turnStatus && !running && p.turnStatus != 'waiting';

  let defaultOpen = !allDone && running && !p.asking;
  let open = override && override.turnId == p.turnId ? override.open : defaultOpen;

  return (
    <TrayRoot>
      <TrayHead
        type="button"
        aria-expanded={open}
        onClick={() => setOverride({ turnId: p.turnId, open: !open })}
      >
        <Ring viewBox="0 0 18 18" $done={allDone}>
          <circle
            cx="9"
            cy="9"
            r="7"
            fill="none"
            stroke={theme.colors.gray350}
            strokeWidth="2.2"
          />
          <circle
            cx="9"
            cy="9"
            r="7"
            fill="none"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            style={{ strokeDashoffset: ringCircumference * (1 - (total ? done / total : 0)) }}
            transform="rotate(-90 9 9)"
          />
        </Ring>
        <TrayTitle>
          {allDone ? `All ${plural(total, 'task')} completed` : `${done} of ${total} tasks`}
        </TrayTitle>
        <TrayCurrent $hidden={open}>{current && !paused ? current.content : ''}</TrayCurrent>
        {paused && (
          <TrayTag>{p.turnStatus == 'failed' ? 'Paused · run failed' : 'Paused'}</TrayTag>
        )}
        <TrayChevron $open={open} />
      </TrayHead>

      <Collapse open={open}>
        <TrayList>
          {p.todos.map(todo => (
            <TodoItem
              key={todo.id}
              todo={todo}
              paused={paused}
              isNew={fresh.has(todo.id)}
              popped={popped.has(todo.id)}
            />
          ))}
        </TrayList>
      </Collapse>
    </TrayRoot>
  );
};
