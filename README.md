# Deepfake Detector Hub (DDH)

## Overview

Deepfake Detector Hub (DDH) is a Web3 project built on the Stacks blockchain using Clarity smart contracts. It addresses the real-world problem of deepfake proliferation in news broadcasts, which contributes to misinformation, erosion of public trust, and potential societal instability. By providing an immutable, decentralized ledger for logging original video and audio sources, DDH enables news organizations, journalists, and the public to verify media authenticity. Integrated AI forensics tools (off-chain, with on-chain result logging) analyze media against logged originals to detect manipulations.

### Key Problems Solved
- **Misinformation in News**: Deepfakes can alter speeches, events, or statements, leading to fake news. DDH ensures tamper-proof logging of source media hashes, allowing verifiable authenticity checks.
- **Lack of Trust in Media**: Centralized verification systems are vulnerable to hacks or bias. DDH's decentralized approach uses blockchain for transparency and immutability.
- **Scalable Forensics**: Integrates with AI tools (e.g., via oracles) to automate deepfake detection, logging results on-chain for auditability.
- **Incentivization for Participation**: Rewards verifiers and reporters with tokens to encourage community-driven validation.
- **Dispute Resolution**: Handles challenges to verifications in a fair, decentralized manner.

The project leverages Stacks' connection to Bitcoin for security, ensuring logs are anchored to the most secure blockchain.

## Architecture

DDH consists of 6 core Clarity smart contracts that interact to form a robust ecosystem:
1. **UserRegistry.clar**: Manages user registration and roles (e.g., news orgs, verifiers, public users).
2. **MediaLog.clar**: Immutable storage for media hashes and metadata from news broadcasts.
3. **VerificationRequest.clar**: Handles submission and processing of verification requests for suspected deepfakes.
4. **AIResultLog.clar**: Logs AI forensics results on-chain, integrated via oracles.
5. **GovernanceToken.clar**: ERC-20-like token (STX-based) for rewards and governance.
6. **DisputeResolution.clar**: Manages disputes over verifications with voting mechanisms.

These contracts are designed to be composable, with clear read-only and public functions for security. Off-chain components include AI models (e.g., using libraries like DeepFace or custom ML) that feed results via oracles (e.g., Chainlink on Stacks).

## Installation and Setup

### Prerequisites
- Stacks CLI (for deployment and testing).
- Node.js (for any off-chain scripts).
- Clarity development environment (e.g., Clarinet).

### Deployment
1. Clone the repository:
   ```
   git clone this-repo
   cd ddh
   ```
2. Install dependencies (if any off-chain):
   ```
   npm install
   ```
3. Deploy contracts using Clarinet:
   ```
   clarinet deploy
   ```
4. Configure oracle integrations (e.g., for AI results).

### Testing
Run unit tests with:
```
clarinet test
```

## Smart Contracts Details

Below are descriptions of each contract, including key functions. Full code is in the `contracts/` directory.

### 1. UserRegistry.clar
Registers users with roles to control access (e.g., only verified news orgs can log media).

Key Functions:
- `register-user (principal user, (string-ascii 32) role)`: Public function to register a user with a role (e.g., "news-org", "verifier").
- `get-user-role (principal user)`: Read-only, returns user's role.
- `is-authorized (principal user, (string-ascii 32) required-role)`: Read-only, checks if user has the required role.

Example Snippet:
```
(define-map users principal (string-ascii 32))

(define-public (register-user (user principal) (role (string-ascii 32)))
  (map-set users user role)
  (ok true)
)
```

### 2. MediaLog.clar
Stores immutable hashes of original video/audio files with metadata (e.g., timestamp, source).

Key Functions:
- `log-media ((buff 32) hash, (string-utf8 256) metadata, uint timestamp)`: Public, logs media if caller is authorized (news-org role).
- `get-media-log ((buff 32) hash)`: Read-only, retrieves metadata for a hash.
- `verify-existence ((buff 32) hash)`: Read-only, checks if hash is logged.

Example Snippet:
```
(define-map media-logs (buff 32) {metadata: (string-utf8 256), timestamp: uint})

(define-public (log-media (hash (buff 32)) (metadata (string-utf8 256)) (timestamp uint))
  (if (is-authorized tx-sender "news-org")
    (map-set media-logs hash {metadata: metadata, timestamp: timestamp})
    (err u401)
  )
  (ok true)
)
```

### 3. VerificationRequest.clar
Allows users to submit media for deepfake verification, triggering AI analysis.

Key Functions:
- `submit-request ((buff 32) suspected-hash, (string-utf8 256) description)`: Public, creates a request ID.
- `get-request-status (uint request-id)`: Read-only, returns status (pending, verified, fake).
- `fulfill-request (uint request-id, bool is-authentic)`: Restricted to oracles/AI integrators.

Example Snippet:
```
(define-map requests uint {hash: (buff 32), status: (string-ascii 32), description: (string-utf8 256)})

(define-data-var request-counter uint u0)

(define-public (submit-request (hash (buff 32)) (description (string-utf8 256)))
  (let ((id (var-get request-counter)))
    (map-set requests id {hash: hash, status: "pending", description: description})
    (var-set request-counter (+ id u1))
    (ok id)
  )
)
```

### 4. AIResultLog.clar
Logs AI forensics results immutably, ensuring auditability.

Key Functions:
- `log-result (uint request-id, bool is-authentic, (string-utf8 512) ai-analysis)`: Restricted, logs AI output.
- `get-result (uint request-id)`: Read-only, retrieves result.
- `integrate-ai (uint request-id)`: Triggers off-chain AI via events.

Example Snippet:
```
(define-map ai-results uint {is-authentic: bool, analysis: (string-utf8 512)})

(define-public (log-result (id uint) (authentic bool) (analysis (string-utf8 512)))
  (if (is-authorized tx-sender "oracle")
    (map-set ai-results id {is-authentic: authentic, analysis: analysis})
    (err u401)
  )
  (ok true)
)
```

### 5. GovernanceToken.clar
Manages DDH tokens for rewards and voting.

Key Functions:
- `mint (principal to, uint amount)`: Restricted, mints tokens.
- `transfer (principal from, principal to, uint amount)`: Public, transfers tokens.
- `get-balance (principal user)`: Read-only.

Example Snippet:
```
(define-fungible-token ddh-token u100000000)

(define-public (transfer (sender principal) (recipient principal) (amount uint))
  (ft-transfer? ddh-token amount sender recipient)
)
```

### 6. DisputeResolution.clar
Handles disputes on verifications with token-based voting.

Key Functions:
- `initiate-dispute (uint request-id, (string-utf8 256) reason)`: Public, starts a dispute.
- `vote-on-dispute (uint dispute-id, bool support-challenge)`: Public, votes with staked tokens.
- `resolve-dispute (uint dispute-id)`: Public, resolves after voting period.

Example Snippet:
```
(define-map disputes uint {request-id: uint, votes-for: uint, votes-against: uint, status: (string-ascii 32)})

(define-public (vote-on-dispute (dispute-id uint) (support bool))
  (let ((balance (ft-get-balance ddh-token tx-sender)))
    (if (> balance u0)
      (if support
        (map-set disputes dispute-id {votes-for: (+ (get votes-for (unwrap-panic (map-get? disputes dispute-id))) u1)})
        (map-set disputes dispute-id {votes-against: (+ (get votes-against (unwrap-panic (map-get? disputes dispute-id))) u1)})
      )
      (err u402)
    )
    (ok true)
  )
)
```

## Usage Examples

1. **Logging Media**: A news org registers and logs a video hash.
2. **Verification**: Public user submits a suspected deepfake; AI analyzes and logs result.
3. **Dispute**: If disputed, community votes using tokens.
4. **Querying**: Anyone can query logs for authenticity.

## Roadmap
- Q1 2026: Mainnet launch.
- Q3 2026: Integrate advanced AI models.
- Future: Partnerships with news outlets.

## Contributing
Pull requests welcome! Follow Clarity best practices.

## License
MIT License. See LICENSE file.