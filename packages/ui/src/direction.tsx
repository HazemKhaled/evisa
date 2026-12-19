"use client";

import { Direction as DirectionPrimitive } from "radix-ui";
import * as React from "react";

type Direction = "ltr" | "rtl";

interface DirectionProviderProps {
  children: React.ReactNode;
  direction?: Direction;
}

const DirectionContext = React.createContext<Direction | undefined>(undefined);

export function DirectionProvider({
  children,
  direction = "ltr",
}: DirectionProviderProps) {
  return (
    <DirectionContext.Provider value={direction}>
      {/* Radix primitives (dropdown, popover, select, navigation menu, tooltip)
          resolve side/align and slide animations from their own direction
          context. Without this, every Radix overlay keeps LTR geometry inside
          an RTL page. */}
      <DirectionPrimitive.DirectionProvider dir={direction}>
        {children}
      </DirectionPrimitive.DirectionProvider>
    </DirectionContext.Provider>
  );
}

export function useDirection() {
  const context = React.useContext(DirectionContext);
  if (context === undefined) {
    throw new Error("useDirection must be used within a DirectionProvider");
  }
  return context;
}
