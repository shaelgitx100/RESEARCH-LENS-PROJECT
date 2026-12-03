"use client";
import React, { useState, useEffect, useCallback } from "react";
import { TextFlippingBoard } from "./ui/text-flipping-board";

const MESSAGES: string[] = [
  "STAY HUNGRY\nDO RESEARCH",
  "EVERY QUESTION STARTS\nWITH A DISCOVERY",
  "THINK DEEPER\nRESEARCH FURTHER",
  "FIND THE GAP\nCREATE THE IMPACT",
  "IDEAS NEED EVIDENCE\nDISCOVERY NEEDS CURIOSITY",
  "CONNECT THE DOTS\nUNLOCK NEW KNOWLEDGE",
  "ONE PAPER AT A TIME\nONE STEP CLOSER TO TRUTH",
  "QUESTION EVERYTHING\nFOLLOW THE EVIDENCE",
  "EXPLORE THE UNKNOWN\nEXPAND WHAT IS KNOWN",
  "READ. THINK. DISCOVER.\nRESEARCH. LEARN. GROW.",
  "YOUR IDEAS MATTER\nYOUR RESEARCH MATTERS",
];

export default function TextFlippingBoardDemo() {
  const [msgIdx, setMsgIdx] = useState(0);

  const next = useCallback(
    () => setMsgIdx((i) => (i + 1) % MESSAGES.length),
    [],
  );

  useEffect(() => {
    const id = setInterval(next, 6000);
    return () => clearInterval(id);
  }, [next]);

  return (
    <section className="tfb-dashboard-section" aria-label="Research motivation board">
      <div className="tfb-dashboard-header">
        <span className="tfb-dashboard-kicker">
          <i className="tfb-dashboard-pulse" aria-hidden="true" />
          RESEARCH PULSE
        </span>
        <span className="tfb-dashboard-caption">
          {msgIdx + 1} / {MESSAGES.length}
        </span>
      </div>
      <div className="flex w-full flex-col items-center justify-center">
        <TextFlippingBoard text={MESSAGES[msgIdx]} />
      </div>
    </section>
  );
}
