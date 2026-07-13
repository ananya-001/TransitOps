import React from "react";

export function Dialog({ open, children }) {
  return (
    <>
      {React.Children.map(children, (child) =>
        React.cloneElement(child, { open })
      )}
    </>
  );
}

export function DialogContent({ open, children }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/40 z-50">
      <div className="bg-white p-6 rounded-lg max-w-lg w-full">
        {children}
      </div>
    </div>
  );
}

export function DialogHeader({ children }) {
  return <div>{children}</div>;
}

export function DialogTitle({ children }) {
  return <h2 className="font-bold text-lg">{children}</h2>;
}

export function DialogFooter({ children }) {
  return <div>{children}</div>;
}

export function DialogTrigger({ children }) {
  return <>{children}</>;
}