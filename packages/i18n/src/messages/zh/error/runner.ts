import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/runner";

export const messages = {
  "error.runner.off": "那台电脑现在不在你添加的电脑中。请在“服务器设置 > 共享”中添加它，或选择另一台电脑。",
  "error.runner.providerMissing": "该运行器上未安装或未登录 AI 服务商。",
  "error.runner.processGone": "运行器停止了助手进程。",
  "error.runner.launchTooLarge": "助手的指令太长，运行器无法接收。",
  "error.runner.offline": "{name} 已离线。请将它开机，或为该对话选择另一台电脑。",
  "error.runner.unsupported": "{name} 上的 OpenBot 版本太旧，无法为这台电脑运行助手。请更新它。",
  "error.runner.removed": "该对话的运行器已被移除。请为该对话选择另一台电脑。",
  "error.runner.providerUnsupported": "{provider} 还不能在另一台电脑上运行。请使用 Claude 或 ChatGPT。",
  "error.runner.providerSignIn": "{provider} 在 {name} 上尚未就绪。请在那里安装并登录。",
  "error.runner.repositoriesIncomplete":
    "有 {count} 个 Git 仓库没有复制到另一台电脑。这些仓库中有符号链接、超过 100 MB 的文件，或一直未解除的 Git 锁。",
  "error.runner.signInExpired": "运行该对话的电脑上未登录 {provider}。请在那里登录，然后重新发送消息。",
  "error.runner.throughLink": "{path} 经过符号链接。OpenBot 不会复制它。",
  "error.runner.tooManyFiles": "{folder} 中的文件超过 {limit} 个，因此 OpenBot 无法复制它。",
  "error.runner.tooManyLinks": "该文件夹中的符号链接太多，无法复制。",
  "error.runner.choicesUnsupported": "该服务器上的对话不能在另一台电脑上运行。",
  "error.runner.chatBusy": "助手正在工作。请等它完成或停止它，然后再更换电脑。",
  "error.runner.computerBusy": "有智能体正在 {name} 上工作。请等它完成或停止它，然后再移除这台电脑。",
  "error.runner.fileMissing": "助手在 {path} 没有文件或文件夹。",
  "error.runner.fileNotCopied": "{path} 没有传到另一台电脑。请重试。",
  "error.runner.fileTooLarge": "{path} 超过 100 MB，因此保留在 {name} 上。OpenBot 没有将它复制到这台电脑。",
  "error.runner.filesUnfinished": "有 {count} 个文件没有传到另一台电脑。OpenBot 会在每个对话轮次重试。",
  "error.runner.installScript": "OpenBot 的安装脚本未能下载。请几分钟后重试。",
  "error.runner.linkLost": "现在无法连接到 {name}。助手会在那里继续工作，OpenBot 会自动重新连接。",
  "error.runner.ownerOnly": "只有所有者可以把这台电脑用作运行器。",
  "error.runner.sshAddress": "请输入 SSH 地址，例如 root@203.0.113.7，或你的 SSH 设置中的名称。",
  "error.runner.sshFailed": "与 {address} 的 SSH 连接失败。{detail}",
  "error.runner.sshHostKey":
    "这台电脑不认识那台电脑的 SSH 密钥。请在终端中运行“{command}”，核对密钥并接受它，然后重试。",
  "error.runner.sshHostKeyChanged":
    "{address} 的 SSH 密钥已更改。如果这不在你的预料之中，请不要继续。如果是你预料之中的更改，请从 known hosts 文件中删除旧密钥，然后重试。",
  "error.runner.sshInstall": "未能在 {address} 上安装 OpenBot。{detail}",
  "error.runner.sshMissing": "这台电脑没有 SSH 程序。请安装 OpenSSH，然后重试。",
  "error.runner.sshNoAnswer": "{address} 上的 OpenBot 没有通过 SSH 响应。",
  "error.runner.sshNotOnline": "{address} 上已有 OpenBot，但它没有及时连接到你的账户。请几分钟后重试。",
  "error.runner.sshOtherAccount":
    "{address} 上的 OpenBot 不是你的在线服务器，或者版本太旧。请在它上面登录你的账户并更新它，然后重试。",
  "error.runner.sshSignIn":
    "{address} 没有接受你的 SSH 密钥。OpenBot 只使用 SSH 密钥，不使用密码。当“{command}”在终端中无需密码即可连接时，再重试。",
  "error.runner.sshSudo": "{address} 上的 SSH 用户必须是 root，或者可以免密码使用 sudo。",
  "error.runner.sshSystem":
    "OpenBot 只能在使用 systemd 的 Linux 上自动安装。请自行在 {address} 上安装 OpenBot 并登录，然后在它的服务器设置中连接 SSH。",
  "error.runner.sshUnknownHost": "没有电脑使用地址 {address}。请检查该地址。",
  "error.runner.sshUnreachable": "{address} 没有通过 SSH 响应。请检查它是否已开机，以及它的 SSH 端口是否开放。",
} as const satisfies PartialTranslation<typeof source>;
