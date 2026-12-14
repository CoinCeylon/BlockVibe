import {
  anchorOperationKey,
  getAnchorOperation
} from './anchorRecovery.mjs';


const EXPECTED_ERRORS = new Map([
  [
    'INVALID_COMMITMENT',
    [400, 'Invalid anchor commitment']
  ],
  [
    'INVALID_JSON',
    [400, 'Invalid JSON request']
  ],
  [
    'INVALID_BODY',
    [400, 'Expected JSON object']
  ],
  [
    'BODY_TOO_LARGE',
    [413, 'Request body too large']
  ],
  [
    'OPERATION_NOT_FOUND',
    [404, 'Anchor operation not found']
  ],
  [
    'ANCHOR_JOURNAL_INVALID',
    [500, 'Anchor journal evidence is invalid']
  ]
]);


// Track only an anchor operation whose executor
// is actually running in this server process.

export function createAnchorActivity() {

  let activeKey = null;

  return {

    isInProgress(kind, digest) {

      return (
        activeKey ===
        anchorOperationKey(kind, digest)
      );
    },

    async run(kind, digest, execute) {

      const key = anchorOperationKey(
        kind,
        digest
      );

      if (typeof execute !== 'function') {
        throw new Error(
          'Anchor executor must be a function'
        );
      }

      if (activeKey !== null) {

        throw Object.assign(
          new Error(
            'Another anchor executor is active'
          ),
          {
            code: 'SERVICE_BUSY',
            httpStatus: 409
          }
        );
      }

      activeKey = key;

      try {

        return await execute();

      } finally {

        activeKey = null;
      }
    }
  };
}


// Read-only authenticated operation lookup.

export async function handleAnchorOperationLookup(
  req,
  res,
  {
    authorized,
    readBody,
    respond,
    lookup = getAnchorOperation,
    isInProgress = () => false
  }
) {

  const path = req.url?.split('?')[0];

  if (
    req.method !== 'POST' ||
    path !== '/v1/anchors/operation'
  ) {
    return false;
  }


  // Authentication is required before body
  // processing or journal access.

  if (!authorized(req)) {

    respond(res, 401, {
      error: 'UNAUTHORIZED'
    });

    return true;
  }


  let result;

  try {

    const body = await readBody(req);

    const evidence = lookup(body);

    result = {
      ...evidence,

      in_progress:
        evidence.state === 'PENDING' &&
        isInProgress(
          body.kind,
          body.digest
        ) === true
    };

  } catch (error) {

    const expected = EXPECTED_ERRORS.get(
      error?.code
    );

    if (
      expected &&
      error.httpStatus === expected[0]
    ) {

      respond(res, expected[0], {
        error: error.code,
        message: expected[1]
      });

    } else {

      respond(res, 500, {
        error: 'REQUEST_FAILED',
        message: 'Anchor operation lookup failed'
      });
    }

    return true;
  }


  respond(res, 200, result);

  return true;
}
