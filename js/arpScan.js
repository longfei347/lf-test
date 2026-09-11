const dgram = require('dgram')
const os = require('os')

// ARP 包头定义
const ARP_HARDWARE_TYPE_ETHERNET = 1
const ARP_PROTOCOL_TYPE_IP = 0x0800
const ARP_HARWARE_SIZE = 6
const ARP_PROTOCOL_SIZE = 4
const ARP_OP_REQUEST = 1

/**
 * 构建 ARP 请求包
 * @param {string} targetIp 目标 IP 地址
 * @returns {Buffer} ARP 请求包
 */
function buildArpRequest(targetIp) {
  const senderHardwareAddress = Buffer.from(os.networkInterfaces()['eth0'][0].mac.replace(/:/g, ''), 'hex')
  const senderProtocolAddress = Buffer.from(os.networkInterfaces()['eth0'][0].address.split('.'))
  const targetHardwareAddress = Buffer.alloc(ARP_HARWARE_SIZE, 0xff)
  const targetProtocolAddress = Buffer.from(targetIp.split('.'))

  const header = Buffer.alloc(28)
  header.writeUInt16BE(ARP_HARDWARE_TYPE_ETHERNET, 0)
  header.writeUInt16BE(ARP_PROTOCOL_TYPE_IP, 2)
  header.writeUInt8(ARP_HARWARE_SIZE, 4)
  header.writeUInt8(ARP_PROTOCOL_SIZE, 5)
  header.writeUInt16BE(ARP_OP_REQUEST, 6)

  const packet = Buffer.concat([header, senderHardwareAddress, senderProtocolAddress, targetHardwareAddress, targetProtocolAddress])
  return packet
}

/**
 * 发送 ARP 请求并监听响应
 * @param {string} targetIp 目标 IP 地址
 * @returns {Promise<{ip: string, mac: string}>}
 */
function sendArpRequest(targetIp) {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4')

    // 发送 ARP 请求包
    const packet = buildArpRequest(targetIp)
    sock.send(packet, 0, packet.length, 0, 'ff:ff:ff:ff:ff:ff', err => {
      if (err) {
        sock.close()
        reject(err)
      }
    })

    // 监听 ARP 响应
    sock.on('message', (msg, rinfo) => {
      if (msg.readUInt16BE(22) === ARP_OP_REQUEST + 1 && msg.toString('utf8', 28, 34) === targetIp) {
        const mac = msg
          .toString('hex', 34, 40)
          .match(/.{1,2}/g)
          .join(':')
        sock.close()
        resolve({ ip: targetIp, mac })
      }
    })

    // 设置超时
    sock.setTimeout(1000)
    sock.on('timeout', () => {
      sock.close()
      reject(new Error(`No response from ${targetIp}`))
    })

    sock.bind()
  })
}

/**
 * 扫描指定网段内的 IP 和 MAC 地址
 * @param {string} startIP 起始 IP 地址
 * @param {string} endIP 结束 IP 地址
 * @returns {Promise<Array<{ ip: string, mac: string }>>}
 */
async function getIpsAndMacsInSubnet(startIP, endIP) {
  const results = []
  let ipNum = ipToNumber(startIP)
  const endNum = ipToNumber(endIP)

  while (ipNum <= endNum) {
    try {
      const ip = numberToIp(ipNum)
      console.log('🚀 ~ getIpsAndMacsInSubnet ~ ip:', ip)
      const result = await sendArpRequest(ip)
      results.push(result)
    } catch (e) {
      // 忽略未响应的 IP
    }
    ipNum++
  }

  return results
}

/**
 * 将 IP 地址转换为数字
 * @param {string} ip IP 地址
 * @returns {number} 数字表示的 IP
 */
function ipToNumber(ip) {
  return ip.split('.').reduce((acc, val) => (acc << 8) + parseInt(val, 10), 0)
}

/**
 * 将数字转换为 IP 地址
 * @param {number} num 数字表示的 IP
 * @returns {string} IP 地址
 */
function numberToIp(num) {
  return [(num >> 24) & 0xff, (num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff].join('.')
}

// 示例用法
;(async () => {
  try {
    const startIP = '192.168.2.1'
    const endIP = '192.168.2.254'

    const ipsAndMacs = await getIpsAndMacsInSubnet(startIP, endIP)
    console.log(ipsAndMacs)
  } catch (error) {
    console.error('Error:', error)
  }
})()
