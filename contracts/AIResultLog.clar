;; contracts/ai-result-log.clar
(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-REQUEST-NOT-FOUND u101)
(define-constant ERR-RESULT-ALREADY-EXISTS u102)
(define-constant ERR-INVALID-CONFIDENCE u103)
(define-constant ERR-INVALID-ANALYSIS-LENGTH u104)
(define-constant ERR-INVALID-MEDIA-HASH u105)
(define-constant ERR-INVALID-VERIFIER u106)
(define-constant ERR-RESULT-IMMUTABLE u107)
(define-constant ERR-INVALID-TIMESTAMP u108)

(define-constant MAX-ANALYSIS-LENGTH u1024)
(define-constant MIN-CONFIDENCE u0)
(define-constant MAX-CONFIDENCE u10000)

(define-data-var oracle-principal (optional principal) none)
(define-data-var verifier-registry principal (as-contract tx-sender))

(define-map verification-requests
  uint
  {
    media-hash: (buff 32),
    requester: principal,
    timestamp: uint,
    status: (string-ascii 20)
  }
)

(define-map ai-results
  uint
  {
    request-id: uint,
    is-authentic: bool,
    confidence: uint,
    analysis: (string-utf8 MAX-ANALYSIS-LENGTH),
    verifier: principal,
    timestamp: uint,
    signature-count: uint,
    finalised: bool
  }
)

(define-map result-history
  { request-id: uint, version: uint }
  {
    is-authentic: bool,
    confidence: uint,
    analysis: (string-utf8 MAX-ANALYSIS-LENGTH),
    verifier: principal,
    timestamp: uint
  }
)

(define-map verifiers principal bool)

(define-data-var next-request-id uint u1)
(define-data-var result-version-nonce uint u0)

(define-read-only (get-request (request-id uint))
  (map-get? verification-requests request-id)
)

(define-read-only (get-result (request-id uint))
  (map-get? ai-results request-id)
)

(define-read-only (get-latest-version (request-id uint))
  (var-get result-version-nonce)
)

(define-read-only (get-historical-result (request-id uint) (version uint))
  (map-get? result-history { request-id: request-id, version: version })
)

(define-read-only (is-verifier (who principal))
  (default-to false (map-get? verifiers who))
)

(define-read-only (validate-confidence (score uint))
  (and (>= score MIN-CONFIDENCE) (<= score MAX-CONFIDENCE))
)

(define-read-only (validate-analysis-length (text (string-utf8 MAX-ANALYSIS-LENGTH)))
  (<= (len text) MAX-ANALYSIS-LENGTH)
)

(define-private (assert-authorised-oracle)
  (let ((oracle (var-get oracle-principal)))
    (asserts!
      (or
        (is-eq tx-sender CONTRACT-OWNER)
        (and (is-some oracle) (is-eq tx-sender (unwrap-panic oracle)))
        (is-verifier tx-sender)
      )
      (err ERR-NOT-AUTHORIZED)
    )
  )
)

(define-public (set-oracle (new-oracle principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) (err ERR-NOT-AUTHORIZED))
    (var-set oracle-principal (some new-oracle))
    (ok true)
  )
)

(define-public (set-verifier-registry (registry principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) (err ERR-NOT-AUTHORIZED))
    (var-set verifier-registry registry)
    (ok true)
  )
)

(define-public (register-verifier (verifier principal))
  (begin
    (asserts! (is-eq tx-sender (var-get verifier-registry)) (err ERR-NOT-AUTHORIZED))
    (map-set verifiers verifier true)
    (ok true)
  )
)

(define-public (create-request (media-hash (buff 32)))
  (let ((request-id (var-get next-request-id)))
    (map-set verification-requests request-id
      {
        media-hash: media-hash,
        requester: tx-sender,
        timestamp: block-height,
        status: "pending"
      }
    )
    (var-set next-request-id (+ request-id u1))
    (print { event: "request-created", request-id: request-id, media-hash: media-hash })
    (ok request-id)
  )
)

(define-public (submit-result
  (request-id uint)
  (is-authentic bool)
  (confidence uint)
  (analysis (string-utf8 MAX-ANALYSIS-LENGTH))
)
  (let (
    (existing-request (map-get? verification-requests request-id))
    (existing-result (map-get? ai-results request-id))
    (current-version (+ (var-get result-version-nonce) u1))
  )
    (asserts! (is-some existing-request) (err ERR-REQUEST-NOT-FOUND))
    (asserts! (is-none existing-result) (err ERR-RESULT-ALREADY-EXISTS))
    (try! (assert-authorised-oracle))
    (asserts! (validate-confidence confidence) (err ERR-INVALID-CONFIDENCE))
    (asserts! (validate-analysis-length analysis) (err ERR-INVALID-ANALYSIS-LENGTH))
    (asserts! (> (len media-hash) u0) (err ERR-INVALID-MEDIA-HASH))

    (map-set ai-results request-id
      {
        request-id: request-id,
        is-authentic: is-authentic,
        confidence: confidence,
        analysis: analysis,
        verifier: tx-sender,
        timestamp: block-height,
        signature-count: u1,
        finalised: false
      }
    )

    (map-set result-history
      { request-id: request-id, version: current-version }
      {
        is-authentic: is-authentic,
        confidence: confidence,
        analysis: analysis,
        verifier: tx-sender,
        timestamp: block-height
      }
    )

    (var-set result-version-nonce current-version)

    (map-set verification-requests request-id
      (merge (unwrap-panic existing-request) { status: "processed" })
    )

    (print {
      event: "result-submitted",
      request-id: request-id,
      is-authentic: is-authentic,
      confidence: confidence,
      verifier: tx-sender
    })

    (ok true)
  )
)

(define-public (challenge-result (request-id uint))
  (let ((result (map-get? ai-results request-id)))
    (asserts! (is-some result) (err ERR-REQUEST-NOT-FOUND))
    (asserts! (not (get finalised (unwrap-panic result))) (err ERR-RESULT-IMMUTABLE))
    (map-set verification-requests request-id
      (merge (unwrap-panic (map-get? verification-requests request-id)) { status: "challenged" })
    )
    (ok true)
  )
)

(define-public (finalise-result (request-id uint))
  (let ((result (map-get? ai-results request-id)))
    (asserts! (is-some result) (err ERR-REQUEST-NOT-FOUND))
    (asserts! (is-eq tx-sender CONTRACT-OWNER) (err ERR-NOT-AUTHORIZED))
    (map-set ai-results request-id
      (merge (unwrap-panic result) { finalised: true })
    )
    (map-set verification-requests request-id
      (merge (unwrap-panic (map-get? verification-requests request-id)) { status: "finalised" })
    )
    (ok true)
  )
)

(define-public (get-all-results-count)
  (ok (- (var-get next-request-id) u1))
)