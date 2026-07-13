import React from "react";

export function Label({ children }) {
  return (
    <label className="text-sm font-medium">
      {children}
    </label>
  );
}