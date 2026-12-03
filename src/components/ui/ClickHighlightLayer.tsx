"use client";

import React, { useEffect, useRef, useState } from "react";

interface ClickPulse {
  id: number;
  x: number;
  y: number;
}

const PRIMARY_INTERACTIVE_SELECTOR = [
  "button:not(:disabled)",
  "a[href]",
  "[role='button']:not([aria-disabled='true'])",
  "[role='tab']",
  "[role='menuitem']",
  "[role='option']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='switch']",
  "summary",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "label",
  "img",
  "svg[role='img']",
  "[data-highlightable='true']",
].join(", ");

const SECONDARY_CONTAINER_SELECTOR = "tbody tr, [role='status'], [role='listitem']";

const CARD_CLASS_HINT = /saas-card|rounded-2xl|rounded-xl|rounded-lg|rounded-full/;

function isBoundedContainer(el: Element): boolean {
  if (
    el.tagName === "HTML" ||
    el.tagName === "BODY" ||
    el.tagName === "MAIN" ||
    el.getAttribute("role") === "dialog" ||
    el.classList.contains("inset-0")
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 18) return false;
  if (rect.width > window.innerWidth * 0.92 && rect.height > window.innerHeight * 0.85) {
    return false;
  }
  return true;
}

/**
 * Resolves the crispest UI target to highlight when a user clicks or touches
 * anywhere in the workspace, working uniformly across buttons, inputs, images,
 * charts, table rows, cards, badges, and modal controls.
 */
function resolveHighlightTarget(startEl: Element): Element | null {
  if (startEl.closest("[data-click-highlight-overlay='true'], [data-no-highlight='true']")) {
    return null;
  }

  const primary = startEl.closest(PRIMARY_INTERACTIVE_SELECTOR);
  if (primary && !primary.closest("[data-no-highlight='true']") && isBoundedContainer(primary)) {
    return primary;
  }

  const secondary = startEl.closest(SECONDARY_CONTAINER_SELECTOR);
  if (
    secondary &&
    !secondary.closest("[data-no-highlight='true']") &&
    isBoundedContainer(secondary)
  ) {
    return secondary;
  }

  // Fallback across the whole project: highlight the nearest compact card, tile, or badge
  let cursor: Element | null = startEl;
  let depth = 0;
  while (cursor && depth < 6) {
    if (cursor.getAttribute("data-no-highlight") === "true") return null;
    const className = typeof cursor.className === "string" ? cursor.className : "";
    const tag = cursor.tagName;
    if (
      (CARD_CLASS_HINT.test(className) || tag === "TD" || tag === "TH") &&
      isBoundedContainer(cursor)
    ) {
      return cursor;
    }
    cursor = cursor.parentElement;
    depth += 1;
  }

  return null;
}

export function ClickHighlightLayer() {
  const [pulses, setPulses] = useState<ClickPulse[]>([]);
  const nextPulseIdRef = useRef(0);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const timerMap = new WeakMap<Element, number>();
    const activeTimeouts = new Set<number>();
    let currentTarget: Element | null = null;
    let isPressed = false;
    let lastTouchPointerMs = 0;

    const clearElementTimer = (el: Element) => {
      const prevTimer = timerMap.get(el);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
        activeTimeouts.delete(prevTimer);
        timerMap.delete(el);
      }
    };

    const scheduleClear = (el: Element, delayMs: number) => {
      clearElementTimer(el);
      const timeoutId = window.setTimeout(() => {
        if (el.isConnected) {
          el.removeAttribute("data-clicked-highlight");
        }
        timerMap.delete(el);
        activeTimeouts.delete(timeoutId);
        if (currentTarget === el) {
          currentTarget = null;
        }
      }, delayMs);
      timerMap.set(el, timeoutId);
      activeTimeouts.add(timeoutId);
    };

    const emitPulse = (x: number, y: number) => {
      if (prefersReducedMotion) return;
      nextPulseIdRef.current += 1;
      const id = nextPulseIdRef.current;
      setPulses((prev) => [...prev.slice(-5), { id, x, y }]);
      const pulseTimeout = window.setTimeout(() => {
        setPulses((prev) => prev.filter((p) => p.id !== id));
        activeTimeouts.delete(pulseTimeout);
      }, 540);
      activeTimeouts.add(pulseTimeout);
    };

    const triggerHighlight = (startEl: Element, x: number, y: number, holdUntilRelease: boolean) => {
      if (startEl.closest("[data-click-highlight-overlay='true']")) return;

      const targetEl = resolveHighlightTarget(startEl);
      emitPulse(x, y);
      if (!targetEl) return;

      if (currentTarget && currentTarget !== targetEl) {
        clearElementTimer(currentTarget);
        if (currentTarget.isConnected) {
          currentTarget.removeAttribute("data-clicked-highlight");
        }
      }

      clearElementTimer(targetEl);
      targetEl.setAttribute("data-clicked-highlight", "true");
      currentTarget = targetEl;
      isPressed = holdUntilRelease;

      // Safety fallback timeout in case pointerup/touchend fires off-window
      scheduleClear(targetEl, holdUntilRelease ? 1800 : 650);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (e.pointerType === "touch") {
        lastTouchPointerMs = Date.now();
      }
      if (!(e.target instanceof Element)) return;
      triggerHighlight(e.target, e.clientX, e.clientY, true);
    };

    const handleTouchStart = (e: TouchEvent) => {
      // Avoid duplicate trigger when PointerEvent already fired for the same touch
      if (Date.now() - lastTouchPointerMs < 90) return;
      const touch = e.touches[0];
      if (!touch || !(e.target instanceof Element)) return;
      triggerHighlight(e.target, touch.clientX, touch.clientY, true);
    };

    const handlePressRelease = () => {
      if (!isPressed) return;
      isPressed = false;
      if (currentTarget && currentTarget.isConnected) {
        scheduleClear(currentTarget, 550);
      }
    };

    const handlePressCancel = () => {
      isPressed = false;
      if (currentTarget) {
        clearElementTimer(currentTarget);
        if (currentTarget.isConnected) {
          currentTarget.removeAttribute("data-clicked-highlight");
        }
        currentTarget = null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const active = document.activeElement;
      if (!(active instanceof Element) || active === document.body || active === document.documentElement) {
        return;
      }
      const tag = active.tagName;
      if (tag === "TEXTAREA" || tag === "SELECT") return;
      if (tag === "A" && e.key === " ") return;
      if (tag === "INPUT") {
        const type = (active as HTMLInputElement).type;
        if (type !== "checkbox" && type !== "radio" && type !== "submit" && type !== "button") {
          return;
        }
      }
      const resolved = resolveHighlightTarget(active);
      if (!resolved) return;
      const rect = resolved.getBoundingClientRect();
      triggerHighlight(
        resolved,
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        false
      );
    };

    const capturePassive = { capture: true, passive: true } as const;
    const captureOnly = { capture: true } as const;

    window.addEventListener("pointerdown", handlePointerDown, capturePassive);
    window.addEventListener("touchstart", handleTouchStart, capturePassive);
    window.addEventListener("pointerup", handlePressRelease, capturePassive);
    window.addEventListener("pointercancel", handlePressCancel, capturePassive);
    window.addEventListener("touchend", handlePressRelease, capturePassive);
    window.addEventListener("touchcancel", handlePressCancel, capturePassive);
    window.addEventListener("keydown", handleKeyDown, capturePassive);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, captureOnly);
      window.removeEventListener("touchstart", handleTouchStart, captureOnly);
      window.removeEventListener("pointerup", handlePressRelease, captureOnly);
      window.removeEventListener("pointercancel", handlePressCancel, captureOnly);
      window.removeEventListener("touchend", handlePressRelease, captureOnly);
      window.removeEventListener("touchcancel", handlePressCancel, captureOnly);
      window.removeEventListener("keydown", handleKeyDown, captureOnly);
      if (currentTarget && currentTarget.isConnected) {
        currentTarget.removeAttribute("data-clicked-highlight");
      }
      for (const timeoutId of activeTimeouts) {
        window.clearTimeout(timeoutId);
      }
      activeTimeouts.clear();
    };
  }, []);

  if (pulses.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-click-highlight-overlay="true"
      className="no-print pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
    >
      {pulses.map((pulse) => (
        <span
          key={pulse.id}
          style={{ left: pulse.x, top: pulse.y }}
          className="click-highlight-ring"
        />
      ))}
    </div>
  );
}
