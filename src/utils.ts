

export function slugify(text: string, maxLen: number = 80): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, maxLen);
}

export async function retry<T>(
  fn: () => Promise<T>,
  retries: number = 2,
  backoffMs: number = 1000
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
    return retry(fn, retries - 1, backoffMs * 2);
  }
}

export async function execCommand(
  cmd: string,
  args: string[],
  timeout: number = 15000
): Promise<string> {
  const proc = Bun.spawn([cmd, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => {
      proc.kill();
      reject(new Error(`Command timed out after ${timeout}ms`));
    }, timeout)
  );

  const outputPromise = new Promise<string>(async (resolve, reject) => {
    try {
      const exitCode = await proc.exited;
      if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        reject(new Error(`Command failed with exit code ${exitCode}: ${stderr}`));
        return;
      }
      const stdout = await new Response(proc.stdout).text();
      resolve(stdout);
    } catch (err) {
      reject(err);
    }
  });

  return Promise.race([outputPromise, timeoutPromise]);
}
