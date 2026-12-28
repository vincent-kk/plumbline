/** Who git writes into the commits made in a worktree, as far as that is set. */
export interface GitUser {
  readonly name?: string;
  readonly email?: string;
}
