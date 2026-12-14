import test from 'node:test';

import assert from 'node:assert/strict';

import {
  mkdtempSync,
  writeFileSync,
  rmSync
} from 'node:fs';

import {
  join,
  isAbsolute
} from 'node:path';

import {
  tmpdir
} from 'node:os';

import {
  fileURLToPath
} from 'node:url';

import {
  spawnSync
} from 'node:child_process';

import {
  generateKeyPairSync,
  createHash
} from 'node:crypto';

import {
  verifyAuthorization
} from '../src/authorization.mjs';

import {
  RUNTIME_SIGNER_PURPOSE,
  publicKeyFingerprint
} from '../src/runtimeSignerConfig.mjs';


// ============================================================
// 1. Test constants
// ============================================================

const CLI = fileURLToPath(
  new URL(
    '../src/runtimeEscrowSignerCli.mjs',
    import.meta.url
  )
);

const REPOSITORY = fileURLToPath(
  new URL('../../../', import.meta.url)
);

const GATE =
  'FAIRTENDER_RUNTIME_SIGNING_ENABLED';

const DIRECTORY =
  'FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR';

const PIN =
  'FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256';

const LIMIT = 65536;

const UUID = number =>
  '00000000-0000-4000-8000-' +
  String(number).padStart(12, '0');


// ============================================================
// 2. Temporary synthetic configuration
// ============================================================

function writeKeys(directory, pair) {

  writeFileSync(
    join(directory, 'private.pem'),

    pair.privateKey.export({
      type: 'pkcs8',
      format: 'pem'
    }),

    { mode: 0o600 }
  );

  writeFileSync(
    join(directory, 'public.pem'),

    pair.publicKey.export({
      type: 'spki',
      format: 'pem'
    })
  );
}


function fixture(t) {

  const directory = mkdtempSync(
    join(tmpdir(), 'fairtender-runtime-test-')
  );

  t.after(() => {

    rmSync(directory, {
      recursive: true,
      force: true
    });

  });

  assert.ok(isAbsolute(directory));

  const pair = generateKeyPairSync(
    'ed25519'
  );

  const mapping = {

    network: 'preprod',

    buyer_organization_id: UUID(1),

    supplier_organization_id: UUID(2),

    buyer_address:
      'addr_test1' + 'q'.repeat(50),

    supplier_address:
      'addr_test1' + 'p'.repeat(50),

    coordinator_address:
      'addr_test1' + 'z'.repeat(50)

  };

  const config = {

    purpose: RUNTIME_SIGNER_PURPOSE,

    wallet_mapping: mapping

  };

  writeFileSync(

    join(directory, 'config.json'),

    JSON.stringify(config),

    { mode: 0o600 }

  );

  writeKeys(directory, pair);

  const snapshot = {

    mode: 'DEMO',

    tender_id: UUID(3),

    winner_id: UUID(4),

    buyer_organization_id: UUID(1),

    supplier_organization_id: UUID(2),

    demo_verification_id: UUID(5),

    rule_commitment: 'a'.repeat(64),

    frozen_bid_set: 'b'.repeat(64),

    rule_anchor: {

      network: 'preprod',

      status: 'CONFIRMED',

      kind: 'rule',

      commitment: 'a'.repeat(64),

      cardano_tx_id: 'c'.repeat(64),

      confirmations: 3,

      block_height: 100

    },

    frozen_anchor: {

      network: 'preprod',

      status: 'CONFIRMED',

      kind: 'frozen',

      commitment: 'b'.repeat(64),

      cardano_tx_id: 'd'.repeat(64),

      confirmations: 3,

      block_height: 101

    },

    deadline_ms: Date.now() + 600000

  };

  return {

    directory,

    pair,

    config,

    mapping,

    snapshot,

    fingerprint: publicKeyFingerprint(
      pair.publicKey
    )

  };
}


// ============================================================
// 3. Isolated CLI subprocess
// ============================================================

function invoke(f, options = {}) {

  const allowed = new Set([

    'PATH',

    'SYSTEMROOT',

    'WINDIR',

    'TEMP',

    'TMP',

    'PATHEXT',

    'COMSPEC'

  ]);

  const environment = {};

  for (const [name, value] of
    Object.entries(process.env)) {

    if (allowed.has(name.toUpperCase())) {

      environment[name] = value;

    }
  }

  environment[GATE] = '1';

  environment[DIRECTORY] = f.directory;

  environment[PIN] = f.fingerprint;

  for (const [name, value] of
    Object.entries(options.env ?? {})) {

    if (value === undefined) {

      delete environment[name];

    } else {

      environment[name] = value;

    }
  }

  const result = spawnSync(

    process.execPath,

    [CLI, ...(options.args ?? [])],

    {

      input: options.input ??
        JSON.stringify(f.snapshot),

      env: environment,

      encoding: 'utf8',

      timeout: 10000,

      maxBuffer: 1024 * 1024,

      windowsHide: true,

      shell: false

    }

  );

  assert.ifError(result.error);

  assert.equal(
    result.signal,
    null,
    'Child process terminated unexpectedly'
  );

  return result;
}


function rejected(result) {

  assert.equal(result.status, 1);

  assert.equal(result.stdout, '');

  assert.equal(

    result.stderr.trim(),

    'RUNTIME_SIGNING_REJECTED'

  );
}


function signed(result) {

  assert.equal(
    result.status,
    0,
    result.stderr
  );

  assert.equal(result.stderr, '');

  return JSON.parse(result.stdout);
}


// ============================================================
// 4. Execution gate and successful signing
// ============================================================

test('rejects invocation without runtime signing gate', t => {

  const f = fixture(t);

  rejected(invoke(f, {

    env: { [GATE]: undefined },

    input: ''

  }));
});


test('rejects incorrect runtime signing gate value', t => {

  const f = fixture(t);

  rejected(invoke(f, {

    env: { [GATE]: 'true' }

  }));
});


test('signs synthetic snapshot using the original protocol', t => {

  const f = fixture(t);

  const before = Date.now();

  const result = signed(invoke(f));

  const after = Date.now();

  const payload = result.authorization.payload;

  assert.deepEqual(

    Object.keys(result).sort(),

    ['authorization', 'frozen_tx', 'rule_tx']

  );

  assert.deepEqual(

    Object.keys(result.authorization).sort(),

    ['payload', 'signature']

  );

  assert.deepEqual(

    Object.keys(payload).sort(),

    [

      'mode',

      'tender_id',

      'winner_id',

      'rule_commitment',

      'frozen_bid_set',

      'proof_ref',

      'buyer_address',

      'supplier_address',

      'coordinator_address',

      'amount_lovelace',

      'deadline_ms',

      'expires_ms'

    ].sort()

  );

  assert.equal(payload.mode, 'DEMO');

  assert.equal(
    payload.tender_id,
    f.snapshot.tender_id
  );

  assert.equal(
    payload.winner_id,
    f.snapshot.winner_id
  );

  assert.equal(
    payload.rule_commitment,
    f.snapshot.rule_commitment
  );

  assert.equal(
    payload.frozen_bid_set,
    f.snapshot.frozen_bid_set
  );

  assert.equal(
    payload.amount_lovelace,
    5000000
  );

  assert.equal(

    payload.proof_ref,

    'demo:' + f.snapshot.demo_verification_id

  );

  assert.equal(
    payload.buyer_address,
    f.mapping.buyer_address
  );

  assert.equal(
    payload.supplier_address,
    f.mapping.supplier_address
  );

  assert.equal(
    payload.coordinator_address,
    f.mapping.coordinator_address
  );

  assert.equal(
    payload.deadline_ms,
    f.snapshot.deadline_ms
  );

  assert.ok(
    payload.expires_ms >= before + 300000
  );

  assert.ok(
    payload.expires_ms <= after + 300000
  );

  assert.ok(
    payload.expires_ms <= payload.deadline_ms
  );

  assert.equal(

    result.rule_tx,

    f.snapshot.rule_anchor.cardano_tx_id

  );

  assert.equal(

    result.frozen_tx,

    f.snapshot.frozen_anchor.cardano_tx_id

  );

  assert.equal(

    Buffer.from(
      result.authorization.signature,
      'base64'
    ).length,

    64

  );

  assert.doesNotThrow(() =>

    verifyAuthorization(

      result.authorization,

      f.pair.publicKey,

      { demo: true, now: after }

    )

  );
});


test('caps authorization expiry at escrow deadline', t => {

  const f = fixture(t);

  f.snapshot.deadline_ms =
    Date.now() + 60000;

  const result = signed(invoke(f));

  assert.equal(

    result.authorization.payload.expires_ms,

    f.snapshot.deadline_ms

  );
});


// ============================================================
// 5. Coordinator key trust
// ============================================================

test('rejects missing or malformed trusted key fingerprint', t => {

  const f = fixture(t);

  for (const value of [
    undefined,
    '',
    'invalid',
    'A'.repeat(64)
  ]) {

    rejected(invoke(f, {

      env: { [PIN]: value }

    }));
  }
});


test('rejects incorrect trusted public key fingerprint', t => {

  const f = fixture(t);

  const other = generateKeyPairSync(
    'ed25519'
  );

  rejected(invoke(f, {

    env: {

      [PIN]: publicKeyFingerprint(
        other.publicKey
      )

    }

  }));
});


test('rejects replacement private and public key pair', t => {

  const f = fixture(t);

  const replacement = generateKeyPairSync(
    'ed25519'
  );

  writeKeys(f.directory, replacement);

  // Preserve the original independently trusted pin.

  rejected(invoke(f));
});


test('rejects mismatched private key with pinned public key', t => {

  const f = fixture(t);

  const replacement = generateKeyPairSync(
    'ed25519'
  );

  writeFileSync(

    join(f.directory, 'private.pem'),

    replacement.privateKey.export({

      type: 'pkcs8',

      format: 'pem'

    })

  );

  rejected(invoke(f));
});


// ============================================================
// 6. Input validation
// ============================================================

test('rejects malformed JSON and invalid UTF-8', t => {

  const f = fixture(t);

  for (const input of [

    '',

    '{"mode":',

    'null',

    '[]',

    Buffer.from([0xff, 0xfe, 0xff])

  ]) {

    rejected(invoke(f, { input }));
  }
});


test('rejects oversized input', t => {

  const f = fixture(t);

  rejected(invoke(f, {

    input: 'x'.repeat(LIMIT + 1)

  }));
});


test('rejects injected amount keys paths wallet and clock fields', t => {

  const f = fixture(t);

  const injections = [

    { amount_lovelace: 9000000 },

    { private_key_path: 'injected.pem' },

    { public_key_path: 'injected.pem' },

    { expectedFingerprint: 'a'.repeat(64) },

    { wallet_mapping: f.mapping },

    { buyer_address: f.mapping.buyer_address },

    { now: Date.now() },

    { expires_ms: Date.now() + 900000 },

    { proof_ref: 'untrusted' },

    {

      rule_anchor: {

        ...f.snapshot.rule_anchor,

        explorer: 'untrusted-extra-field'

      }

    }

  ];

  for (const extra of injections) {

    rejected(invoke(f, {

      input: JSON.stringify({

        ...f.snapshot,

        ...extra

      })

    }));
  }
});


test('rejects VERIFIED or unknown authorization mode', t => {

  const f = fixture(t);

  for (const mode of [
    'VERIFIED',
    'UNKNOWN',
    ''
  ]) {

    rejected(invoke(f, {

      input: JSON.stringify({

        ...f.snapshot,

        mode

      })

    }));
  }
});


test('rejects unmapped buyer and supplier organizations', t => {

  const f = fixture(t);

  for (const field of [

    'buyer_organization_id',

    'supplier_organization_id'

  ]) {

    rejected(invoke(f, {

      input: JSON.stringify({

        ...f.snapshot,

        [field]: UUID(999)

      })

    }));
  }
});


test('rejects invalid or unconfirmed anchor evidence', t => {

  const f = fixture(t);

  const modifications = [

    { network: 'mainnet' },

    { status: 'PENDING' },

    { kind: 'bid' },

    { commitment: 'e'.repeat(64) },

    { confirmations: 1 },

    { block_height: 0 },

    { cardano_tx_id: 'invalid' }

  ];

  for (const change of modifications) {

    rejected(invoke(f, {

      input: JSON.stringify({

        ...f.snapshot,

        rule_anchor: {

          ...f.snapshot.rule_anchor,

          ...change

        }

      })

    }));
  }

  rejected(invoke(f, {

    input: JSON.stringify({

      ...f.snapshot,

      frozen_anchor: {

        ...f.snapshot.frozen_anchor,

        cardano_tx_id:
          f.snapshot.rule_anchor.cardano_tx_id

      }

    })

  }));
});


test('rejects expired or invalid escrow deadlines', t => {

  const f = fixture(t);

  for (const deadline_ms of [

    Date.now() - 1000,

    0,

    1.5,

    Number.MAX_SAFE_INTEGER + 1

  ]) {

    rejected(invoke(f, {

      input: JSON.stringify({

        ...f.snapshot,

        deadline_ms

      })

    }));
  }
});


// ============================================================
// 7. Trusted configuration files
// ============================================================

test('rejects missing required configuration files', t => {

  for (const filename of [

    'config.json',

    'public.pem',

    'private.pem'

  ]) {

    const f = fixture(t);

    rmSync(
      join(f.directory, filename)
    );

    rejected(invoke(f));
  }
});


test('rejects oversized trusted configuration files', t => {

  for (const filename of [

    'config.json',

    'public.pem',

    'private.pem'

  ]) {

    const f = fixture(t);

    writeFileSync(

      join(f.directory, filename),

      Buffer.alloc(LIMIT + 1, 65)

    );

    rejected(invoke(f));
  }
});


test('rejects invalid configuration purpose or extra fields', t => {

  const f = fixture(t);

  const configurations = [

    {

      ...f.config,

      purpose: 'OFFLINE_TEST_ONLY'

    },

    {

      ...f.config,

      amount_lovelace: 9000000

    },

    {

      ...f.config,

      wallet_mapping: {

        ...f.mapping,

        network: 'mainnet'

      }

    }

  ];

  for (const config of configurations) {

    writeFileSync(

      join(f.directory, 'config.json'),

      JSON.stringify(config)

    );

    rejected(invoke(f));
  }
});


test('rejects relative and repository configuration directories', t => {

  const f = fixture(t);

  for (const directory of [

    undefined,

    '',

    'tests',

    REPOSITORY

  ]) {

    rejected(invoke(f, {

      env: {

        [DIRECTORY]: directory

      }

    }));
  }
});


test('rejects unexpected command-line arguments', t => {

  const f = fixture(t);

  rejected(invoke(f, {

    args: [

      '--offline-test-config',

      f.directory

    ]

  }));
});


test('rejects non-Ed25519 coordinator keys', t => {

  const f = fixture(t);

  const other = generateKeyPairSync(

    'ec',

    { namedCurve: 'prime256v1' }

  );

  writeKeys(f.directory, other);

  const fingerprint = createHash('sha256')

    .update(other.publicKey.export({

      type: 'spki',

      format: 'der'

    }))

    .digest('hex');

  rejected(invoke(f, {

    env: {

      [PIN]: fingerprint

    }

  }));
});
