
export class TransactionQueue {
  #tail = Promise.resolve();
  #pending = 0;
  #active = 0;
  #blocked = null;

  get status() {
    return {
      pending: this.#pending,
      active: this.#active,
      blocked: this.#blocked !== null,
      blockedByTx: this.#blocked?.txHash ?? null
    };
  }

  enqueue(task) {
    if (typeof task !== 'function') {
      return Promise.reject(
        new TypeError('Transaction task must be a function')
      );
    }

    this.#pending++;

    const execute = async () => {
      this.#pending--;

      // Prevent new transactions while a previous
      // submission has an uncertain outcome.
      if (this.#blocked) {
        const error = new Error(
          'Transaction queue blocked; reconciliation required',
          { cause: this.#blocked }
        );

        error.code = 'QUEUE_BLOCKED';
        error.txHash = this.#blocked.txHash ?? null;

        throw error;
      }

      this.#active++;

      try {
        return await task();

      } catch (error) {

        // Do not continue automatically when a
        // transaction may already have been submitted.
        if (
          error?.submitted === true ||
          error?.submissionUnknown === true
        ) {
          this.#blocked = error;
        }

        throw error;

      } finally {
        this.#active--;
      }
    };

    const result = this.#tail.then(execute);

    // Keep ordinary failures from breaking the queue.
    this.#tail = result.catch(() => {});

    return result;
  }

  async idle() {
    await this.#tail;
  }
}

// Shared queue for the Cardano module
export const transactionQueue =
  new TransactionQueue();
