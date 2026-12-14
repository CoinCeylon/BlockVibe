use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/address.{VerificationKey}
use cardano/assets
use cardano/transaction.{OutputReference, Transaction, find_input}

pub type EscrowDatum {
  tender_hash: ByteArray,
  winner_hash: ByteArray,
  rule_commitment: ByteArray,
  frozen_bid_set: ByteArray,
  proof_hash: ByteArray,
  buyer: VerificationKeyHash,
  supplier: VerificationKeyHash,
  coordinator: VerificationKeyHash,
  amount: Int,
  deadline: Int,
}

pub type EscrowAction {
  Release
  Refund
}

fn paid(tx: Transaction, recipient: VerificationKeyHash, amount: Int) -> Bool {
  list.any(tx.outputs, fn(o) {
    and {
      o.address.payment_credential == VerificationKey(recipient),
      assets.lovelace_of(o.value) >= amount,
    }
  })
}

validator escrow {
  spend(datum: Option<EscrowDatum>, action: EscrowAction, own_ref: OutputReference, tx: Transaction) {
    expect Some(d) = datum
    expect Some(own) = find_input(tx.inputs, own_ref)
    let same_script = list.filter(tx.inputs, fn(i) {
      i.output.address.payment_credential == own.output.address.payment_credential
    })
    // Single escrow input, exact ADA-only deposit; fees paid separately.
    and {
      d.amount > 0,
      own.output.value == assets.from_lovelace(d.amount),
      list.length(same_script) == 1,
      when action is {
        Release -> and {
          list.has(tx.extra_signatories, d.coordinator),
          interval.is_entirely_before(tx.validity_range, d.deadline),
          paid(tx, d.supplier, d.amount),
        }
        Refund -> and {
          list.has(tx.extra_signatories, d.buyer),
          interval.is_entirely_after(tx.validity_range, d.deadline),
          paid(tx, d.buyer, d.amount),
        }
      },
    }
  }
  else(_) { fail }
}
