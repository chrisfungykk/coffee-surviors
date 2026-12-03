"""Map Docker CLI failures to operator messages without echoing command output."""

MESSAGES = {
    'docker_permission': '目前程序沒有權限連線到 Docker 引擎。請用可使用該引擎的帳戶開啟專案，並在同一個終端機確認 docker info 可連線。',
    'docker_engine_unavailable': '無法連線到目前 Docker context 的引擎。請開啟 Docker Desktop，等引擎就緒後執行 docker info 再試。',
    'docker_file_permission': 'Docker 回報檔案或目錄存取被拒。請確認執行帳戶可讀取建置檔與掛載目錄，並可寫入該步驟的輸出位置。',
    'docker_port_permission': 'Docker 無法綁定主機連接埠。請確認 .env 的 COFFEE_PORT 可使用，或改用其他可用連接埠。',
    'docker_registry_permission': '映像登錄服務拒絕存取。請檢查該映像名稱及目前 Docker 帳戶的讀取權限。',
}


def docker_failure(stderr, *, engine_probe=False):
    message = stderr.casefold().replace('\\','/')
    denied = any(word in message for word in (
        'access is denied', 'access denied', 'permission denied', 'operation not permitted',
        '拒絕存取', '存取被拒', '拒绝访问', '權限不足', '权限不足',
    ))
    engine = any(word in message for word in (
        'docker daemon', 'docker api', 'docker engine', 'docker.sock', '//./pipe/', 'npipe:',
    ))
    if 'pull access denied' in message or 'denied: requested access' in message:
        return 'docker_registry_permission'
    if ('bind:' in message or 'listen tcp' in message) and (denied or 'forbidden by its access permissions' in message or '10013' in message):
        return 'docker_port_permission'
    if 'mounts denied' in message:
        return 'docker_file_permission'
    if denied:
        if engine or (engine_probe and message.strip().rstrip('.。') in ('access is denied','access denied','permission denied','拒絕存取','拒绝访问')):
            return 'docker_permission'
        return 'docker_file_permission'
    if engine_probe or engine and any(word in message for word in (
        'cannot find', 'cannot connect', 'connection refused', 'no such file', '找不到',
    )):
        return 'docker_engine_unavailable'
    return None
