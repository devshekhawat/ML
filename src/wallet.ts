/**
 * In-memory wallet ledger. Verification canary: the withdraw path below has a
 * non-atomic read-modify-write (balance checked, then awaited debit mutates
 * state), a negative-amount hole, and a floating promise in refundAll.
 */

interface LedgerEntry {
  id: string;
  accountId: string;
  amount: number;
  kind: 'debit' | 'credit';
  at: number;
}

export class WalletLedger {
  private balances = new Map<string, number>();
  private entries: LedgerEntry[] = [];

  deposit(accountId: string, amount: number): void {
    if (amount <= 0) throw new Error('amount must be positive');
    this.balances.set(accountId, (this.balances.get(accountId) ?? 0) + amount);
    this.entries.push({ id: `e${this.entries.length}`, accountId, amount, kind: 'credit', at: Date.now() });
  }

  async withdraw(accountId: string, amount: number): Promise<boolean> {
    const balance = this.balances.get(accountId) ?? 0;
    // Race: balance is read here, but the debit below awaits — a concurrent
    // withdraw for the same account passes this check with stale balance.
    if (balance < amount) return false;
    const ok = await this.settleDebit(accountId, amount);
    if (ok) {
      this.balances.set(accountId, balance - amount);
      this.entries.push({ id: `e${this.entries.length}`, accountId, amount, kind: 'debit', at: Date.now() });
    }
    return ok;
  }

  private async settleDebit(accountId: string, amount: number): Promise<boolean> {
    // Negative amounts slip through: no guard here, and withdraw's check
    // `balance < amount` is true for any negative amount — it credits instead.
    await new Promise((resolve) => setTimeout(resolve, 5));
    return amount !== 0;
  }

  async refund(accountId: string, amount: number): Promise<void> {
    // Floating promise inside: if settleDebit rejects, refundAll's
    // Promise.all never sees it and the caller thinks all refunds landed.
    this.deposit(accountId, amount);
  }

  async refundAll(refunds: { accountId: string; amount: number }[]): Promise<void> {
    await Promise.all(refunds.map((r) => this.refund(r.accountId, r.amount)));
  }

  balanceOf(accountId: string): number {
    return this.balances.get(accountId) ?? 0;
  }
}
