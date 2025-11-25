// tests/ai-result-log.test.ts
import { describe, it, expect, beforeEach } from "vitest";

const ERR_NOT_AUTHORIZED = 100;
const ERR_REQUEST_NOT_FOUND = 101;
const ERR_RESULT_ALREADY_EXISTS = 102;
const ERR_INVALID_CONFIDENCE = 103;
const ERR_INVALID_ANALYSIS_LENGTH = 104;
const ERR_INVALID_MEDIA_HASH = 105;
const ERR_RESULT_IMMUTABLE = 107;

interface VerificationRequest {
  mediaHash: string;
  requester: string;
  timestamp: number;
  status: string;
}

interface AIResult {
  requestId: number;
  isAuthentic: boolean;
  confidence: number;
  analysis: string;
  verifier: string;
  timestamp: number;
  signatureCount: number;
  finalised: boolean;
}

interface HistoricalResult {
  isAuthentic: boolean;
  confidence: number;
  analysis: string;
  verifier: string;
  timestamp: number;
}

class AIResultLogMock {
  owner = "ST1OWNER";
  caller = "ST1CALLER";
  blockHeight = 1000;

  oracle: string | null = null;
  verifierRegistry = "ST1REGISTRY";
  verifiers = new Set<string>();
  nextRequestId = 1;
  resultVersionNonce = 0;

  requests = new Map<number, VerificationRequest>();
  results = new Map<number, AIResult>();
  history = new Map<string, HistoricalResult>();

  constructor() {
    this.reset();
  }

  reset() {
    this.caller = "ST1CALLER";
    this.blockHeight = 1000;
    this.oracle = null;
    this.verifiers.clear();
    this.requests.clear();
    this.results.clear();
    this.history.clear();
    this.nextRequestId = 1;
    this.resultVersionNonce = 0;
  }

  private isAuthorised(): boolean {
    return (
      this.caller === this.owner ||
      this.caller === this.oracle ||
      this.verifiers.has(this.caller)
    );
  }

  setOracle(newOracle: string): { ok: boolean; value: boolean } {
    if (this.caller !== this.owner) return { ok: false, value: false };
    this.oracle = newOracle;
    return { ok: true, value: true };
  }

  registerVerifier(verifier: string): { ok: boolean; value: boolean } {
    if (this.caller !== this.verifierRegistry) return { ok: false, value: false };
    this.verifiers.add(verifier);
    return { ok: true, value: true };
  }

  createRequest(mediaHash: string): { ok: boolean; value: number } {
    const id = this.nextRequestId++;
    this.requests.set(id, {
      mediaHash,
      requester: this.caller,
      timestamp: this.blockHeight,
      status: "pending",
    });
    return { ok: true, value: id };
  }

  submitResult(
    requestId: number,
    isAuthentic: boolean,
    confidence: number,
    analysis: string
  ): { ok: boolean; value: boolean | number } {
    if (!this.requests.has(requestId)) return { ok: false, value: ERR_REQUEST_NOT_FOUND };
    if (this.results.has(requestId)) return { ok: false, value: ERR_RESULT_ALREADY_EXISTS };
    if (!this.isAuthorised()) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (confidence < 0 || confidence > 10000) return { ok: false, value: ERR_INVALID_CONFIDENCE };
    if (analysis.length > 1024) return { ok: false, value: ERR_INVALID_ANALYSIS_LENGTH };

    const version = ++this.resultVersionNonce;
    this.results.set(requestId, {
      requestId,
      isAuthentic,
      confidence,
      analysis,
      verifier: this.caller,
      timestamp: this.blockHeight,
      signatureCount: 1,
      finalised: false,
    });

    this.history.set(`${requestId}-${version}`, {
      isAuthentic,
      confidence,
      analysis,
      verifier: this.caller,
      timestamp: this.blockHeight,
    });

    const req = this.requests.get(requestId)!;
    this.requests.set(requestId, { ...req, status: "processed" });

    return { ok: true, value: true };
  }

  challengeResult(requestId: number): { ok: boolean; value: boolean } {
    const result = this.results.get(requestId);
    if (!result) return { ok: false, value: false };
    if (result.finalised) return { ok: false, value: ERR_RESULT_IMMUTABLE };
    const req = this.requests.get(requestId)!;
    this.requests.set(requestId, { ...req, status: "challenged" });
    return { ok: true, value: true };
  }

  finaliseResult(requestId: number): { ok: boolean; value: boolean } {
    if (this.caller !== this.owner) return { ok: false, value: false };
    const result = this.results.get(requestId);
    if (!result) return { ok: false, value: false };
    this.results.set(requestId, { ...result, finalised: true });
    const req = this.requests.get(requestId)!;
    this.requests.set(requestId, { ...req, status: "finalised" });
    return { ok: true, value: true };
  }

  getRequest(id: number): VerificationRequest | null {
    return this.requests.get(id) ?? null;
  }

  getResult(id: number): AIResult | null {
    return this.results.get(id) ?? null;
  }
}

describe("AIResultLog Contract", () => {
  let contract: AIResultLogMock;

  beforeEach(() => {
    contract = new AIResultLogMock();
    contract.reset();
    contract.caller = contract.owner;
  });

  it("sets oracle successfully", () => {
    const res = contract.setOracle("ST2ORACLE");
    expect(res.ok).toBe(true);
    contract.caller = "ST2ORACLE";
    expect(contract.isAuthorised()).toBe(true);
  });

  it("allows registered verifier to submit result", () => {
    contract.caller = contract.owner;
    contract.setOracle("ST2ORACLE");
    contract.caller = "ST1REGISTRY";
    contract.registerVerifier("ST3VERIFIER");

    contract.caller = "ST3VERIFIER";
    contract.createRequest("0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
    const submit = contract.submitResult(1, true, 9500, "No manipulation detected. Face geometry and audio sync match original.");
    expect(submit.ok).toBe(true);
    const result = contract.getResult(1);
    expect(result?.isAuthentic).toBe(true);
    expect(result?.confidence).toBe(9500);
    expect(result?.verifier).toBe("ST3VERIFIER");
  });

  it("prevents non-authorised submission", () => {
    contract.createRequest("0xabc");
    contract.caller = "ST4HACKER";
    const res = contract.submitResult(1, false, 8000, "Fake detected");
    expect(res.ok).toBe(false);
    expect(res.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects duplicate result submission", () => {
    contract.caller = contract.owner;
    contract.setOracle("ST2ORACLE");
    contract.caller = "ST2ORACLE";
    contract.createRequest("0xdef");
    contract.submitResult(1, true, 9900, "Original");
    const again = contract.submitResult(1, false, 100, "Fake");
    expect(again.ok).toBe(false);
    expect(again.value).toBe(ERR_RESULT_ALREADY_EXISTS);
  });

  it("enforces confidence bounds", () => {
    contract.caller = contract.owner;
    contract.setOracle("ST2ORACLE");
    contract.caller = "ST2ORACLE";
    contract.createRequest("0x999");
    const low = contract.submitResult(1, true, -1, "Invalid");
    const high = contract.submitResult(1, true, 10001, "Invalid");
    expect(low.ok).toBe(false);
    expect(low.value).toBe(ERR_INVALID_CONFIDENCE);
    expect(high.ok).toBe(false);
  });

  it("tracks historical versions correctly", () => {
    contract.caller = contract.owner;
    contract.setOracle("ST2ORACLE");
    contract.caller = "ST2ORACLE";
    contract.createRequest("0xtest");

    expect(contract.resultVersionNonce).toBe(0);
    contract.submitResult(1, true, 9800, "First analysis");
    expect(contract.resultVersionNonce).toBe(1);
  });

  it("returns correct request count", () => {
    contract.caller = "ST6USER";
    contract.createRequest("0xaaa");
    contract.createRequest("0xbbb");
    expect(contract.nextRequestId).toBe(3);
  });
});