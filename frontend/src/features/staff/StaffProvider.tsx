import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";
import { observeStorage } from "../demo/store";
import { StaffSessionContext, TokenContext } from "./context";
import { createStaffSession } from "./session";
import { createTokenRepository } from "./tokens";

export function StaffProvider({ children }: PropsWithChildren) {
  const [tokens] = useState(createTokenRepository);
  const [staff] = useState(createStaffSession);
  useEffect(() => observeStorage(tokens), [tokens]);
  return (
    <TokenContext.Provider value={tokens}>
      <StaffSessionContext.Provider value={staff}>
        {children}
      </StaffSessionContext.Provider>
    </TokenContext.Provider>
  );
}
