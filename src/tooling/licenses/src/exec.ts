export let run = (command: string[], cwd: string) => {
  let result = Bun.spawnSync(command, { cwd, stdout: 'pipe', stderr: 'pipe' });

  if (result.exitCode !== 0) {
    throw new Error(
      `${command.join(' ')} failed in ${cwd}: ${result.stderr.toString().trim().slice(-2000)}`
    );
  }

  return result.stdout.toString();
};
