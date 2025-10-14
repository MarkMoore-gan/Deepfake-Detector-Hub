import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 401;
const ERR_INVALID_HASH = 402;
const ERR_INVALID_METADATA = 403;
const ERR_INVALID_TIMESTAMP = 404;
const ERR_INVALID_SOURCE = 405;
const ERR_INVALID_MEDIA_TYPE = 406;
const ERR_INVALID_DURATION = 407;
const ERR_INVALID_RESOLUTION = 408;
const ERR_INVALID_FILE_SIZE = 409;
const ERR_LOG_ALREADY_EXISTS = 410;
const ERR_AUTHORITY_NOT_VERIFIED = 412;
const ERR_MAX_LOGS_EXCEEDED = 413;
const ERR_INVALID_LOCATION = 414;
const ERR_INVALID_COPYRIGHT = 415;
const ERR_INVALID_VERIFIER = 417;
const ERR_INVALID_BROADCAST_ID = 418;
const ERR_INVALID_CHANNEL = 419;
const ERR_INVALID_TAGS = 420;

interface MediaLog {
  metadata: string;
  timestamp: number;
  source: string;
  mediaType: string;
  duration: number;
  resolution: string;
  fileSize: number;
  location: string;
  copyright: string;
  status: boolean;
  verifier: string;
  broadcastId: string;
  channel: string;
  tags: string[];
}

interface LogUpdate {
  updateMetadata: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class MediaLogMock {
  state: {
    nextLogId: number;
    maxLogs: number;
    loggingFee: number;
    authorityContract: string | null;
    userRegistryContract: string | null;
    mediaLogs: Map<string, MediaLog>;
    logUpdates: Map<string, LogUpdate>;
    logsBySource: Map<string, string>;
  } = {
    nextLogId: 0,
    maxLogs: 1000000,
    loggingFee: 100,
    authorityContract: null,
    userRegistryContract: null,
    mediaLogs: new Map(),
    logUpdates: new Map(),
    logsBySource: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorizedRoles: Map<string, Set<string>> = new Map([["news-org", new Set(["ST1TEST"])]]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextLogId: 0,
      maxLogs: 1000000,
      loggingFee: 100,
      authorityContract: null,
      userRegistryContract: null,
      mediaLogs: new Map(),
      logUpdates: new Map(),
      logsBySource: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorizedRoles = new Map([["news-org", new Set(["ST1TEST"])]]);
    this.stxTransfers = [];
  }

  isAuthorized(user: string, role: string): Result<boolean> {
    const roles = this.authorizedRoles.get(role);
    return { ok: true, value: roles ? roles.has(user) : false };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setUserRegistryContract(contractPrincipal: string): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (this.caller !== this.state.authorityContract) return { ok: false, value: false };
    this.state.userRegistryContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setLoggingFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (this.caller !== this.state.authorityContract) return { ok: false, value: false };
    this.state.loggingFee = newFee;
    return { ok: true, value: true };
  }

  logMedia(
    hash: string,
    metadata: string,
    timestamp: number,
    source: string,
    mediaType: string,
    duration: number,
    resolution: string,
    fileSize: number,
    location: string,
    copyright: string,
    verifier: string,
    broadcastId: string,
    channel: string,
    tags: string[]
  ): Result<string | number> {
    if (this.state.nextLogId >= this.state.maxLogs) return { ok: false, value: ERR_MAX_LOGS_EXCEEDED };
    if (hash.length !== 64) return { ok: false, value: ERR_INVALID_HASH };
    if (!metadata || metadata.length > 256) return { ok: false, value: ERR_INVALID_METADATA };
    if (timestamp < this.blockHeight) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (!source || source.length > 100) return { ok: false, value: ERR_INVALID_SOURCE };
    if (!["video", "audio", "image"].includes(mediaType)) return { ok: false, value: ERR_INVALID_MEDIA_TYPE };
    if (duration <= 0) return { ok: false, value: ERR_INVALID_DURATION };
    if (!resolution || resolution.length > 20) return { ok: false, value: ERR_INVALID_RESOLUTION };
    if (fileSize <= 0) return { ok: false, value: ERR_INVALID_FILE_SIZE };
    if (location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (copyright.length > 100) return { ok: false, value: ERR_INVALID_COPYRIGHT };
    if (verifier === this.caller) return { ok: false, value: ERR_INVALID_VERIFIER };
    if (broadcastId.length > 50) return { ok: false, value: ERR_INVALID_BROADCAST_ID };
    if (channel.length > 50) return { ok: false, value: ERR_INVALID_CHANNEL };
    if (tags.length > 10) return { ok: false, value: ERR_INVALID_TAGS };
    if (!this.isAuthorized(this.caller, "news-org").value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.state.mediaLogs.has(hash)) return { ok: false, value: ERR_LOG_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.loggingFee, from: this.caller, to: this.state.authorityContract });

    const log: MediaLog = {
      metadata,
      timestamp,
      source,
      mediaType,
      duration,
      resolution,
      fileSize,
      location,
      copyright,
      status: true,
      verifier,
      broadcastId,
      channel,
      tags,
    };
    this.state.mediaLogs.set(hash, log);
    this.state.logsBySource.set(source, hash);
    this.state.nextLogId++;
    return { ok: true, value: hash };
  }

  getMediaLog(hash: string): MediaLog | null {
    return this.state.mediaLogs.get(hash) || null;
  }

  updateMediaLog(hash: string, updateMetadata: string, updateTimestamp: number): Result<boolean> {
    const log = this.state.mediaLogs.get(hash);
    if (!log) return { ok: false, value: false };
    if (log.verifier !== this.caller) return { ok: false, value: false };
    if (!updateMetadata || updateMetadata.length > 256) return { ok: false, value: false };
    if (updateTimestamp < this.blockHeight) return { ok: false, value: false };

    const updated: MediaLog = {
      ...log,
      metadata: updateMetadata,
      timestamp: updateTimestamp,
    };
    this.state.mediaLogs.set(hash, updated);
    this.state.logUpdates.set(hash, {
      updateMetadata,
      updateTimestamp,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getLogCount(): Result<number> {
    return { ok: true, value: this.state.nextLogId };
  }

  verifyExistence(hash: string): Result<boolean> {
    return { ok: true, value: this.state.mediaLogs.has(hash) };
  }
}

describe("MediaLog", () => {
  let contract: MediaLogMock;

  beforeEach(() => {
    contract = new MediaLogMock();
    contract.reset();
  });

  it("logs media successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    const result = contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1", "tag2"]
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(hash);

    const log = contract.getMediaLog(hash);
    expect(log?.metadata).toBe("Test metadata");
    expect(log?.timestamp).toBe(100);
    expect(log?.source).toBe("Test source");
    expect(log?.mediaType).toBe("video");
    expect(log?.duration).toBe(300);
    expect(log?.resolution).toBe("1080p");
    expect(log?.fileSize).toBe(1024);
    expect(log?.location).toBe("Test location");
    expect(log?.copyright).toBe("Test copyright");
    expect(log?.verifier).toBe("ST3VERIFIER");
    expect(log?.broadcastId).toBe("broadcast123");
    expect(log?.channel).toBe("channel1");
    expect(log?.tags).toEqual(["tag1", "tag2"]);
    expect(contract.stxTransfers).toEqual([{ amount: 100, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate logs", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    const result = contract.logMedia(
      hash,
      "New metadata",
      200,
      "New source",
      "audio",
      600,
      "720p",
      2048,
      "New location",
      "New copyright",
      "ST4VERIFIER",
      "broadcast456",
      "channel2",
      ["tag3"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_LOG_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.authorizedRoles.set("news-org", new Set());
    const hash = "a".repeat(64);
    const result = contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects logging without authority contract", () => {
    const hash = "a".repeat(64);
    const result = contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(63);
    const result = contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid media type", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    const result = contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "invalid",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MEDIA_TYPE);
  });

  it("rejects update for non-existent log", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    const result = contract.updateMediaLog(hash, "New metadata", 200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-verifier", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    const result = contract.updateMediaLog(hash, "New metadata", 200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets logging fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.setLoggingFee(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.loggingFee).toBe(200);
    contract.caller = "ST1TEST";
    const hash = "a".repeat(64);
    contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    expect(contract.stxTransfers).toEqual([{ amount: 200, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects logging fee change without authority", () => {
    const result = contract.setLoggingFee(200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct log count", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash1 = "a".repeat(64);
    const hash2 = "b".repeat(64);
    contract.logMedia(
      hash1,
      "Metadata1",
      100,
      "Source1",
      "video",
      300,
      "1080p",
      1024,
      "Location1",
      "Copyright1",
      "ST3VERIFIER",
      "broadcast1",
      "channel1",
      ["tag1"]
    );
    contract.logMedia(
      hash2,
      "Metadata2",
      200,
      "Source2",
      "audio",
      600,
      "720p",
      2048,
      "Location2",
      "Copyright2",
      "ST4VERIFIER",
      "broadcast2",
      "channel2",
      ["tag2"]
    );
    const result = contract.getLogCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("verifies existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    contract.logMedia(
      hash,
      "Test metadata",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    const result = contract.verifyExistence(hash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.verifyExistence("b".repeat(64));
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses parameters with Clarity types", () => {
    const metadata = stringUtf8CV("Test metadata");
    const timestamp = uintCV(100);
    const source = stringUtf8CV("Test source");
    expect(metadata.value).toBe("Test metadata");
    expect(timestamp.value).toEqual(BigInt(100));
    expect(source.value).toBe("Test source");
  });

  it("rejects logging with empty metadata", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = "a".repeat(64);
    const result = contract.logMedia(
      hash,
      "",
      100,
      "Test source",
      "video",
      300,
      "1080p",
      1024,
      "Test location",
      "Test copyright",
      "ST3VERIFIER",
      "broadcast123",
      "channel1",
      ["tag1"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_METADATA);
  });

  it("rejects logging with max logs exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxLogs = 1;
    const hash1 = "a".repeat(64);
    const hash2 = "b".repeat(64);
    contract.logMedia(
      hash1,
      "Metadata1",
      100,
      "Source1",
      "video",
      300,
      "1080p",
      1024,
      "Location1",
      "Copyright1",
      "ST3VERIFIER",
      "broadcast1",
      "channel1",
      ["tag1"]
    );
    const result = contract.logMedia(
      hash2,
      "Metadata2",
      200,
      "Source2",
      "audio",
      600,
      "720p",
      2048,
      "Location2",
      "Copyright2",
      "ST4VERIFIER",
      "broadcast2",
      "channel2",
      ["tag2"]
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_LOGS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("sets user registry contract successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.setUserRegistryContract("ST3REGISTRY");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.userRegistryContract).toBe("ST3REGISTRY");
  });
});