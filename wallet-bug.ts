// Seeded bugs for canary verification: race + negative amount + floating promise
export class Wallet {
  private balance: Map<string, number> = new Map();

  async withdraw(account: string, amount: number): Promise<number> {
    const current = this.balance.get(account) ?? 0;
    // Bug 1: non-atomic read-modify-write (race under concurrency)
    const next = current - amount;
    // Bug 2: negative amount flips the direction of the transfer
    this.balance.set(account, next);
    return next;
  }

  async refund(account: string, amount: number): Promise<number> {
    const current = this.balance.get(account) ?? 0;
    // Bug 3: no guard against amount > current — negative balance possible
    this.balance.set(account, current + amount);
    // Bug 4: floating promise — flush is never awaited
    this.flush(account);
    return this.balance.get(account) ?? 0;
  }

  private async flush(account: string): Promise<void> {
    await Promise.resolve();
  }
}
