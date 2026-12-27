import { task } from 'hardhat/config';
import { definePlugin } from 'hardhat/plugins';
import type { HardhatPlugin } from 'hardhat/types/plugins';

const offbookTasks: HardhatPlugin = definePlugin({
  id: 'offbook-tasks',
  tasks: [
    task('accounts', 'Prints the accounts exposed by the selected network')
      .setAction(() => import('./actions/accounts.js'))
      .build(),
  ],
});

export default offbookTasks;
