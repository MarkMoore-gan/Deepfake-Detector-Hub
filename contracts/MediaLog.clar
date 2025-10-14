(define-constant ERR-NOT-AUTHORIZED u401)
(define-constant ERR-INVALID-HASH u402)
(define-constant ERR-INVALID-METADATA u403)
(define-constant ERR-INVALID-TIMESTAMP u404)
(define-constant ERR-INVALID-SOURCE u405)
(define-constant ERR-INVALID-MEDIA-TYPE u406)
(define-constant ERR-INVALID-DURATION u407)
(define-constant ERR-INVALID-RESOLUTION u408)
(define-constant ERR-INVALID-FILE-SIZE u409)
(define-constant ERR-LOG-ALREADY-EXISTS u410)
(define-constant ERR-INVALID-UPDATE-PARAM u411)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u412)
(define-constant ERR-MAX-LOGS-EXCEEDED u413)
(define-constant ERR-INVALID-LOCATION u414)
(define-constant ERR-INVALID-COPYRIGHT u415)
(define-constant ERR-INVALID-STATUS u416)
(define-constant ERR-INVALID-VERIFIER u417)
(define-constant ERR-INVALID-BROADCAST-ID u418)
(define-constant ERR-INVALID-CHANNEL u419)
(define-constant ERR-INVALID-TAGS u420)

(define-data-var next-log-id uint u0)
(define-data-var max-logs uint u1000000)
(define-data-var logging-fee uint u100)
(define-data-var authority-contract (optional principal) none)
(define-data-var user-registry-contract (optional principal) none)

(define-map media-logs
  (buff 32)
  {
    metadata: (string-utf8 256),
    timestamp: uint,
    source: (string-utf8 100),
    media-type: (string-utf8 20),
    duration: uint,
    resolution: (string-utf8 20),
    file-size: uint,
    location: (string-utf8 100),
    copyright: (string-utf8 100),
    status: bool,
    verifier: principal,
    broadcast-id: (string-utf8 50),
    channel: (string-utf8 50),
    tags: (list 10 (string-utf8 20))
  }
)

(define-map logs-by-source
  (string-utf8 100)
  (buff 32)
)

(define-map log-updates
  (buff 32)
  {
    update-metadata: (string-utf8 256),
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-media-log (hash (buff 32)))
  (map-get? media-logs hash)
)

(define-read-only (get-log-updates (hash (buff 32)))
  (map-get? log-updates hash)
)

(define-read-only (is-log-registered (hash (buff 32)))
  (is-some (map-get? media-logs hash))
)

(define-private (validate-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-HASH))
)

(define-private (validate-metadata (metadata (string-utf8 256)))
  (if (and (> (len metadata) u0) (<= (len metadata) u256))
      (ok true)
      (err ERR-INVALID-METADATA))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-source (source (string-utf8 100)))
  (if (and (> (len source) u0) (<= (len source) u100))
      (ok true)
      (err ERR-INVALID-SOURCE))
)

(define-private (validate-media-type (mtype (string-utf8 20)))
  (if (or (is-eq mtype "video") (is-eq mtype "audio") (is-eq mtype "image"))
      (ok true)
      (err ERR-INVALID-MEDIA-TYPE))
)

(define-private (validate-duration (dur uint))
  (if (> dur u0)
      (ok true)
      (err ERR-INVALID-DURATION))
)

(define-private (validate-resolution (res (string-utf8 20)))
  (if (and (> (len res) u0) (<= (len res) u20))
      (ok true)
      (err ERR-INVALID-RESOLUTION))
)

(define-private (validate-file-size (size uint))
  (if (> size u0)
      (ok true)
      (err ERR-INVALID-FILE-SIZE))
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (<= (len loc) u100)
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-copyright (copy (string-utf8 100)))
  (if (<= (len copy) u100)
      (ok true)
      (err ERR-INVALID-COPYRIGHT))
)

(define-private (validate-verifier (ver principal))
  (if (not (is-eq ver tx-sender))
      (ok true)
      (err ERR-INVALID-VERIFIER))
)

(define-private (validate-broadcast-id (bid (string-utf8 50)))
  (if (<= (len bid) u50)
      (ok true)
      (err ERR-INVALID-BROADCAST-ID))
)

(define-private (validate-channel (chan (string-utf8 50)))
  (if (<= (len chan) u50)
      (ok true)
      (err ERR-INVALID-CHANNEL))
)

(define-private (validate-tags (tags (list 10 (string-utf8 20))))
  (if (<= (len tags) u10)
      (ok true)
      (err ERR-INVALID-TAGS))
)

(define-private (is-authorized (user principal) (role (string-ascii 32)))
  (match (var-get user-registry-contract)
    registry
      (contract-call? registry is-authorized user role)
    (err ERR-NOT-AUTHORIZED)
  )
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-user-registry-contract (contract-principal principal))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (var-set user-registry-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-logs (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (var-set max-logs new-max)
    (ok true)
  )
)

(define-public (set-logging-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (var-set logging-fee new-fee)
    (ok true)
  )
)

(define-public (log-media
  (hash (buff 32))
  (metadata (string-utf8 256))
  (timestamp uint)
  (source (string-utf8 100))
  (media-type (string-utf8 20))
  (duration uint)
  (resolution (string-utf8 20))
  (file-size uint)
  (location (string-utf8 100))
  (copyright (string-utf8 100))
  (verifier principal)
  (broadcast-id (string-utf8 50))
  (channel (string-utf8 50))
  (tags (list 10 (string-utf8 20)))
)
  (let (
    (next-id (var-get next-log-id))
    (current-max (var-get max-logs))
    (authority (var-get authority-contract))
  )
    (asserts! (< next-id current-max) (err ERR-MAX-LOGS-EXCEEDED))
    (try! (validate-hash hash))
    (try! (validate-metadata metadata))
    (try! (validate-timestamp timestamp))
    (try! (validate-source source))
    (try! (validate-media-type media-type))
    (try! (validate-duration duration))
    (try! (validate-resolution resolution))
    (try! (validate-file-size file-size))
    (try! (validate-location location))
    (try! (validate-copyright copyright))
    (try! (validate-verifier verifier))
    (try! (validate-broadcast-id broadcast-id))
    (try! (validate-channel channel))
    (try! (validate-tags tags))
    (asserts! (is-none (map-get? media-logs hash)) (err ERR-LOG-ALREADY-EXISTS))
    (try! (is-authorized tx-sender "news-org"))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get logging-fee) tx-sender authority-recipient))
    )
    (map-set media-logs hash
      {
        metadata: metadata,
        timestamp: timestamp,
        source: source,
        media-type: media-type,
        duration: duration,
        resolution: resolution,
        file-size: file-size,
        location: location,
        copyright: copyright,
        status: true,
        verifier: verifier,
        broadcast-id: broadcast-id,
        channel: channel,
        tags: tags
      }
    )
    (map-set logs-by-source source hash)
    (var-set next-log-id (+ next-id u1))
    (print { event: "media-logged", hash: hash })
    (ok hash)
  )
)

(define-public (update-media-log
  (hash (buff 32))
  (update-metadata (string-utf8 256))
  (update-timestamp uint)
)
  (let ((log (map-get? media-logs hash)))
    (match log
      l
        (begin
          (asserts! (is-eq (get verifier l) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-metadata update-metadata))
          (try! (validate-timestamp update-timestamp))
          (map-set media-logs hash
            {
              metadata: update-metadata,
              timestamp: update-timestamp,
              source: (get source l),
              media-type: (get media-type l),
              duration: (get duration l),
              resolution: (get resolution l),
              file-size: (get file-size l),
              location: (get location l),
              copyright: (get copyright l),
              status: (get status l),
              verifier: (get verifier l),
              broadcast-id: (get broadcast-id l),
              channel: (get channel l),
              tags: (get tags l)
            }
          )
          (map-set log-updates hash
            {
              update-metadata: update-metadata,
              update-timestamp: update-timestamp,
              updater: tx-sender
            }
          )
          (print { event: "media-log-updated", hash: hash })
          (ok true)
        )
      (err ERR-LOG-ALREADY-EXISTS)
    )
  )
)

(define-public (get-log-count)
  (ok (var-get next-log-id))
)

(define-public (verify-existence (hash (buff 32)))
  (ok (is-log-registered hash))
)