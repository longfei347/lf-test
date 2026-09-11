// 2024-06-21
// 2024-06-24
// 2024-06-25
// 2024-06-26
// 2024-06-27
// 2024-06-28
function generatePassword() {
  const length = Math.floor(Math.random() * 9) + 8 // 随机长度8-16
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*?~^'

  let password = ''
  for (let i = 0; i < length; i++) {
    password += charset.charAt(Math.floor(Math.random() * charset.length))
  }

  return password
}

function validatePassword(password) {
  // 校验密码长度
  if (password.length < 8 || password.length > 16) {
    return false
  }

  // 校验密码包含大写字母、小写字母、数字和特殊符号
  const hasUpperCase = /[A-Z]/.test(password)
  const hasLowerCase = /[a-z]/.test(password)
  const hasNumbers = /\d/.test(password)
  const hasSpecialChars = /[!@#$%&*?~^]/.test(password)

  return hasUpperCase && hasLowerCase && hasNumbers && hasSpecialChars
}

// 使用示例
const password = generatePassword()
console.log(`Generated Password: ${password}`)

// 校验密码
if (validatePassword(password)) {
  console.log('Password is valid.')
} else {
  console.log('Password is invalid.')
}

// 随机生成的 6 位数字密码
function generateRandomPassword() {
  const min = 100000
  const max = 999999
  return Math.floor(Math.random() * (max - min + 1)) + min
}

const randomPassword = generateRandomPassword()
console.log('随机生成的 6 位数字密码:', randomPassword)

// 随机生成8位字母和数字的密码
function generateRandomPassword() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let password = ''
  for (let i = 0; i < 8; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return password
}
// if (!data.create_time) {
//   // data.create_time = new Date().toISOString().slice(0, 19).replace('T', ' ')
//   data.create_time = new Date().toLocaleString('zh', { hour12: false }).replace(/\/\d+/g, a => (a.length < 3 ? `-0${a.substring(1)}` : `-${a.substring(1)}`))
// }
// data.update_time = new Date().toISOString().slice(0, 19).replace('T', ' ')
// data.update_time = new Date().toLocaleString('zh', { hour12: false }).replace(/\/\d+/g, a => (a.length < 3 ? `-0${a.substring(1)}` : `-${a.substring(1)}`))

/* let [result] = await connection.query('SELECT * FROM kilo_camera where id=?', [id])
  if (result.length === 0) {
    return null
  }
  result = result.map(row => {
    const camelCaseRow = {}
    for (const key in row) {
      const camelCaseKey = key.replace(/_([a-z])/g, (match, group) => group.toUpperCase())
      camelCaseRow[camelCaseKey] = row[key]
    }
    return camelCaseRow
  }) */

// 将驼峰转成下划线
/* let values = Object.keys(data).reduce((acc, key) => ((acc[camelToSnake(key)] = data[key]), acc), {})
const sql = `UPDATE kilo_camera SET ${setParts.join(', ')} WHERE id=?`
const [r] = await connection.query('UPDATE kilo_camera SET ? where id=?', [values, id])
if (r.affectedRows > 0) {
  console.log('更新成功')
  return data
} else {
  console.log('更新失败')
  return null
} */

/* {
  "code": 200,
  "msg": "操作成功",
  "data": {
      "id": "1782670953481400321",
      "roomNum": "SZCP010121",
      "roomName": "电房001",
      "cameraName": null,
      "nvrIp": "192.168.10.11",
      "cameraIp": "192.168.10.12",
      "cameraMac": "00:00:00:36",
      "snNum": "10909223",
      "manufacturer": "HK",
      "activatePwd": "",
      "cameraType": 1,
      "devVersion": "1.0.1",
      "channelType": 1,
      "harmonyAuth": "iwwwwwwwwweew21212=",
      "nvrUrl": null,
      "isHarmony": 0,
      "gbCode": "33030000001320000014",
      "gbPwd": "888888",
      "stationCode":"1320000014",
      "stationIp": "192.168.1.121",
      "stationPort": 112,
      "stationAuthType": 0,
      "stationHeartbeat": 86400,
      "stationProtocolVersion": 0,
      "stationSipTransType": "tcp",
      "stationRegisterRsTime": 60,
      "stationEnable": 1,
      "harmonyPlatformIp": "192.168.1.111",
      "harmonyPlatformPort": 641,
      "harmonyPlatformUsername": "adminhm",
      "harmonyPlatformPwd": "888888",
      "state": 0
    }
  }*/
// cameraType：摄像头类型【1：枪机、2：球机、3：半球】
// isHarmony：是否鸿蒙[1:是，0：否]
// stationAuthType：认证方式[0 - MD5/SHA256，1 - SHA256]
// stationProtocolVersion 协议版本 0：T.28181-2011 1：T.28181-2016 2：T.28181-2022
// state 状态【0：初始状态，1：主站完成，2：鸿蒙完成，3：主站鸿蒙完成，4：已同步至nvr,5:名称已回流】
fastify.post('/kilo/camera', async function (request, reply) {
  let data = request.body

  const sql = `INSERT INTO kilo_camera (user,pass) VALUES (${data.values.map(() => '?').join(', ')})`
  const [result] = await connection.query(sql, values)
  if (result.affectedRows === 1) {
    console.log('添加成功')
    process.env.NODE_ENV === 'production' && (data = await syncCamera(data))
    sendCamera(data, headers)
  }
})

// const [res] = await connection.query(`select count(0) as total from kilo_camera where camera_ip = ? and camera_mac = ?`, [data.cameraIp, data.cameraMac])
// if (res[0].total > 0) {
//   console.log('🚀 ~ 该摄像头已存在')
//   // return { msg: '该摄像头已存在', code: 200, data }
// }

// let rooms = []
// import('../../assets/roomName.json').then(r => {
//   console.log("🚀 ~ import ~ r:", r)

//   rooms = r.default
// })
let roomNum = ref('')
watch(roomNum, newValue => {
  const selectedOption = rooms.find(option => option.code === newValue)
  if (selectedOption) {
    roomName.value = selectedOption.name
  }
})
// 登陆校验
/* const token = request.headers.authorization
    if (!token) {
      reply.code(401).send({
        code: 401,
        msg: 'token无效'
      })
    }
    let { username, password } = fastify.jwt.verify(token.split(' ')[1])

    const sql = 'SELECT * FROM user WHERE username = ? and password = ?'
    const [rows] = await connection.execute(sql, [username, password])
    if (rows.length === 0) {
      reply.code(401).send({
        code: 401,
        msg: 'token无效'
      })
    }
    return true */
/* try {
      let rr = await request.jwtVerify() // 检查 token 是否有效
      console.log('🚀 ~ Protected resource accessed successfully:', rr)
      return { message: 'Protected resource accessed successfully' }
    } catch (error) {
      reply.code(401).send({ error: 'Unauthorized' }) // 如果 token 无效，返回 401 Unauthorized
    } */
/* const transport = pino.transport({
    targets: [
      {
        level: 'warn',
        target: 'pino/file',
        options: {
          destination: './logs/fastify.log'
        }
      },
      {
        level: 'info',
        target: 'pino-elasticsearch',
        options: {
          node: 'http://localhost:9200'
        }
      },
      {
        level: 'info',
        target: 'pino-pretty'
      }
    ]
  })
  fastify.log = pino(transport) */
/* const fs = require('fs')
let fileStream = fs.createWriteStream('./logs/app.log', { flags: 'a' })
const fastify = require('fastify')({ logger: true })

// 配置日志级别
fastify.log.level = 'info'

// 创建美化后的日志输出流
const prettyStream = pinoPretty({
  colorize: true,
  translateTime: true,
  ignore: 'pid,hostname'
})
fileStream = pino.destination({
  dest: './logs/fastify.log',
  sync: false
})

// 将日志输出到文件
fastify.log.pipe(fileStream)
// 将日志输出到控制台，格式化为人类可读
fastify.log.pipe(prettyStream)
// Pass --options via CLI arguments in command to enable these options.
return {
  logger: {
    level: 'warn', // 设置日志级别
    prettyPrint: true, // 是否美化输出
    transport: {
      target: 'pino-pretty',
      options: {
        translateTime: 'HH:MM:ss',
        ignore: 'pid,hostname'
      }
    },
    serializers: {
      // 可以自定义序列化器
      req(request) {
        return { url: request.url }
      }
    },
    // 输出到控制台
    console: {
      target: 'stdout'
    },
    // 输出到文件
    file: {
      target: './logs/fastify.log'
    }
  }
} */
// 配置日志
// 使用 pretty 作为日志记录器的流
/* fastify.log
    .child({ stream: pino.pretty })
    .pipe(
      pinoPretty({
        colorize: true,
        translateTime: true,
        ignore: 'pid,hostname'
      })
    )
    .pipe(
      pino.destination({
        destination: './logs/fastify.log',
        sync: false
      })
    ) */
// fastify.log.level = 'info'
// console.log('🚀 ~ options:', fastify.log.child)

// 将日志输出到文件和控制台 todo
// fastify.log.child({}).pipe(fileStream) // error
fastify.log.stream = pino.multistream([
  // pino.pretty(),
  pino.destination({
    dest: './logs/app.log',
    level: 'info',
    sync: false
  }),
  pino.destination({
    dest: './logs/error.log',
    level: 'error',
    sync: false
  }),
  pino.destination({
    dest: './logs/warn.log',
    level: 'warn',
    sync: false
  })
])
// config.js
/* module.exports = {
  logger: {
    level: 'warn', // 设置日志级别
    prettyPrint: true, // 是否美化输出
    transport: {
      target: 'pino-pretty',
      options: {
        translateTime: 'HH:MM:ss',
        ignore: 'pid,hostname'
      }
    },
    serializers: {
      // 可以自定义序列化器
      req(request) {
        return { url: request.url }
      }
    },
    // 输出到控制台
    console: {
      target: 'stdout'
    },
    // 输出到文件
    file: {
      target: './logs/fastify.log'
    }
  }
}

// fastify app.js中options配置
const options = {
  // 日志配置
  logger: {
    level: 'info', // 设置日志级别，可选值有 'error', 'warn', 'info', 'debug', 'trace'
    serializers: {
      // 自定义日志序列化器
      res: res => ({
        statusCode: res.statusCode,
        statusMessage: res.statusMessage
      })
    }
  },

  // HTTP 解析配置
  http: {
    parser: {
      // 设置解析器，可选值有 'http1' 和 'http2'
      parseAs: 'http1'
    }
  },

  // 服务器配置
  server: {
    // 设置服务器地址
    host: 'localhost',
    // 设置服务器端口
    port: 3000,
    // 设置最大并发连接数
    maxConnections: 1000
  },

  // 插件配置
  plugins: {
    // 例如，启用 fastify-cors 插件
    fastifyCors: {
      origin: '*', // 设置允许的跨域请求源
      methods: ['GET', 'POST'] // 设置允许的 HTTP 方法
    }
  }

  // 其他 Fastify 配置选项...
}
 */
fetch('/roomName.json', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json'
  }
})
  .then(response => response.json())
  .then(data => {
    console.log(data)
  })

let diff = Object.keys(data).some(itm => {
  if (data[itm] && camelData[itm] !== data[itm]) {
    return true
  }
})
if (diff) {
  await updateCamera(Object.assign(camelData, data))
}
sendNvr(camelData, headers)

// 定时任务每天
// const mysql = require('mysql2/promise')
// const cron = require('node-cron')

// 创建数据库连接
async function createConnection() {
  return await mysql.createConnection({
    host: 'localhost',
    user: 'your_username',
    password: 'your_password',
    database: 'your_database'
  })
}

// 查询并删除 state:6 的离线设备
async function deleteOfflineDevices() {
  const connection = await createConnection()

  try {
    const [rows] = await connection.execute('DELETE FROM kilo_camera WHERE state = 6 AND update_time < NOW() - INTERVAL 1 DAY')

    console.log(`Deleted ${rows.affectedRows} rows`)
  } catch (error) {
    console.error('Error deleting offline devices:', error)
  } finally {
    connection.end()
  }
}

// 设置定时任务，每天执行一次
cron.schedule('0 0 * * *', async () => {
  console.log('Running deleteOfflineDevices task...')
  await deleteOfflineDevices()
})

console.log('Cron job started')
// ////
let aa = {
  roomNum: 'SZCP010121',
  roomName: '电房001/防区001',
  nvrIp: '192.168.10.1',
  gatewayDevIp: '192.168.10.12',
  gatewayDevPort: 5060,
  url: 'https://nvrIP:nvr端口/nvr/camera',
  cameraIp: '192.168.10.12',
  cameraMac: '00:00:00:36',
  snNum: '10909223',
  manufacturer: 'HK',
  cameraType: 1,
  devVersion: '1.0.1',
  channelNum: 1,
  harmonyAuth: 'iwwwwwwwwweew21212='
}
console.log('🚀 ~ request:', Object.keys(request), request.headers.origin)

req = {
  corsPreflightEnabled: false,
  id: 'req-1',
  log: {},
  params: {},
  query: {
    pageNum: '1',
    pageSize: '10'
  },
  raw: {
    _consuming: false,
    _dumped: false,
    _events: {},
    _readableState: {
      awaitDrainWriters: null,
      buffer: [],
      bufferIndex: 0,
      highWaterMark: 16384,
      length: 0,
      pipes: []
    },
    aborted: false,
    client: {
      _closeAfterHandlingError: false,
      _events: {
        close: [null, null],
        end: [null, null]
      },
      _eventsCount: 8,
      _hadError: false,
      _host: null,
      _httpMessage: {
        _closed: false,
        _contentLength: null,
        _defaultKeepAlive: true,
        _events: {},
        _eventsCount: 1,
        _expect_continue: false,
        _hasBody: true,
        _header: null,
        _headerSent: false,
        _keepAliveTimeout: 72000,
        _last: false,
        _maxRequestsPerSocket: 0,
        _removedConnection: false,
        _removedContLen: false,
        _removedTE: false,
        _sent100: false,
        _trailer: '',
        chunkedEncoding: false,
        destroyed: false,
        finished: false,
        maxRequestsOnConnectionReached: false,
        outputData: [],
        outputSize: 0,
        req: '[Circular]',
        sendDate: true,
        shouldKeepAlive: false,
        socket: '[Circular]',
        strictContentLength: false,
        useChunkedEncodingByDefault: true,
        writable: true
      },
      _parent: null,
      _paused: false,
      _pendingData: null,
      _pendingEncoding: '',
      _readableState: {
        awaitDrainWriters: null,
        buffer: [],
        bufferIndex: 0,
        highWaterMark: 16384,
        length: 0,
        pipes: []
      },
      _server: {
        _connectionKey: '6:::1:3002',
        _connections: 1,
        _events: {},
        _eventsCount: 7,
        _handle: {
          reading: false
        },
        _unref: false,
        _usingWorkers: false,
        _workers: [],
        allowHalfOpen: true,
        connectionsCheckingInterval: 30000,
        headersTimeout: 60000,
        highWaterMark: 16384,
        httpAllowHalfOpen: false,
        keepAlive: false,
        keepAliveInitialDelay: 0,
        keepAliveTimeout: 72000,
        maxHeadersCount: null,
        maxRequestsPerSocket: 0,
        noDelay: true,
        pauseOnConnect: false,
        rejectNonStandardBodyWrites: false,
        requestTimeout: 0,
        requireHostHeader: true,
        timeout: 0
      },
      _sockname: null,
      _writableState: {
        bufferedIndex: 0,
        corked: 0,
        highWaterMark: 16384,
        length: 0,
        pendingcb: 0,
        writelen: 0
      },
      allowHalfOpen: true,
      connecting: false,
      parser: {
        0: null,
        _consumed: true,
        _headers: [],
        _url: '',
        incoming: '[Circular]',
        joinDuplicateHeaders: null,
        maxHeaderPairs: 2000,
        outgoing: null,
        socket: '[Circular]'
      },
      server: {
        _connectionKey: '6:::1:3002',
        _connections: 1,
        _events: {},
        _eventsCount: 7,
        _handle: {
          reading: false
        },
        _unref: false,
        _usingWorkers: false,
        _workers: [],
        allowHalfOpen: true,
        connectionsCheckingInterval: 30000,
        headersTimeout: 60000,
        highWaterMark: 16384,
        httpAllowHalfOpen: false,
        keepAlive: false,
        keepAliveInitialDelay: 0,
        keepAliveTimeout: 72000,
        maxHeadersCount: null,
        maxRequestsPerSocket: 0,
        noDelay: true,
        pauseOnConnect: false,
        rejectNonStandardBodyWrites: false,
        requestTimeout: 0,
        requireHostHeader: true,
        timeout: 0
      }
    },
    complete: false,
    httpVersion: '1.1',
    httpVersionMajor: 1,
    httpVersionMinor: 1,
    joinDuplicateHeaders: null,
    method: 'GET',
    rawHeaders: [
      'cookie',
      'Hm_lvt_8b02a318fde5831da10426656a43d03c=1705886490; _ga=GA1.1.1809952881.1705886490; _ga_73YJPXJTLX=GS1.1.1705886489.1.1.1705887530.0.0.0',
      'accept-language',
      'zh-CN,zh;q=0.9',
      'accept-encoding',
      'gzip, deflate, br, zstd',
      'referer',
      'http://localhost:10000/camera',
      'sec-fetch-dest',
      'empty',
      'sec-fetch-mode',
      'cors',
      'sec-fetch-site',
      'same-origin',
      'sec-ch-ua-platform',
      '"Windows"',
      'user-agent',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
      'authorization',
      'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6ImxvbmciLCJwYXNzd29yZCI6IjEyMyIsImlhdCI6MTcyMzc3ODQ0NywiZXhwIjoxNzIzODAwMDQ3fQ.Y_O4aIedKeRPlm5VVLsQM1O80tkoBHqxCYqJfFmqlOo',
      'sec-ch-ua-mobile',
      '?0',
      'accept',
      'application/json, text/plain, */*',
      'sec-ch-ua',
      '"Not)A;Brand";v="99", "Google Chrome";v="127", "Chromium";v="127"',
      'cache-control',
      'no-cache',
      'pragma',
      'no-cache',
      'connection',
      'close',
      'host',
      'localhost:3002'
    ],
    rawTrailers: [],
    socket: {
      _closeAfterHandlingError: false,
      _events: {
        close: [null, null],
        end: [null, null]
      },
      _eventsCount: 8,
      _hadError: false,
      _host: null,
      _httpMessage: {
        _closed: false,
        _contentLength: null,
        _defaultKeepAlive: true,
        _events: {},
        _eventsCount: 1,
        _expect_continue: false,
        _hasBody: true,
        _header: null,
        _headerSent: false,
        _keepAliveTimeout: 72000,
        _last: false,
        _maxRequestsPerSocket: 0,
        _removedConnection: false,
        _removedContLen: false,
        _removedTE: false,
        _sent100: false,
        _trailer: '',
        chunkedEncoding: false,
        destroyed: false,
        finished: false,
        maxRequestsOnConnectionReached: false,
        outputData: [],
        outputSize: 0,
        req: '[Circular]',
        sendDate: true,
        shouldKeepAlive: false,
        socket: '[Circular]',
        strictContentLength: false,
        useChunkedEncodingByDefault: true,
        writable: true
      },
      _parent: null,
      _paused: false,
      _pendingData: null,
      _pendingEncoding: '',
      _readableState: {
        awaitDrainWriters: null,
        buffer: [],
        bufferIndex: 0,
        highWaterMark: 16384,
        length: 0,
        pipes: []
      },
      _server: {
        _connectionKey: '6:::1:3002',
        _connections: 1,
        _events: {},
        _eventsCount: 7,
        _handle: {
          reading: false
        },
        _unref: false,
        _usingWorkers: false,
        _workers: [],
        allowHalfOpen: true,
        connectionsCheckingInterval: 30000,
        headersTimeout: 60000,
        highWaterMark: 16384,
        httpAllowHalfOpen: false,
        keepAlive: false,
        keepAliveInitialDelay: 0,
        keepAliveTimeout: 72000,
        maxHeadersCount: null,
        maxRequestsPerSocket: 0,
        noDelay: true,
        pauseOnConnect: false,
        rejectNonStandardBodyWrites: false,
        requestTimeout: 0,
        requireHostHeader: true,
        timeout: 0
      },
      _sockname: null,
      _writableState: {
        bufferedIndex: 0,
        corked: 0,
        highWaterMark: 16384,
        length: 0,
        pendingcb: 0,
        writelen: 0
      },
      allowHalfOpen: true,
      connecting: false,
      parser: {
        0: null,
        _consumed: true,
        _headers: [],
        _url: '',
        incoming: '[Circular]',
        joinDuplicateHeaders: null,
        maxHeaderPairs: 2000,
        outgoing: null,
        socket: '[Circular]'
      },
      server: {
        _connectionKey: '6:::1:3002',
        _connections: 1,
        _events: {},
        _eventsCount: 7,
        _handle: {
          reading: false
        },
        _unref: false,
        _usingWorkers: false,
        _workers: [],
        allowHalfOpen: true,
        connectionsCheckingInterval: 30000,
        headersTimeout: 60000,
        highWaterMark: 16384,
        httpAllowHalfOpen: false,
        keepAlive: false,
        keepAliveInitialDelay: 0,
        keepAliveTimeout: 72000,
        maxHeadersCount: null,
        maxRequestsPerSocket: 0,
        noDelay: true,
        pauseOnConnect: false,
        rejectNonStandardBodyWrites: false,
        requestTimeout: 0,
        requireHostHeader: true,
        timeout: 0
      }
    },
    statusCode: null,
    statusMessage: null,
    upgrade: false,
    url: '/kilo/camera/list?pageNum=1&pageSize=10'
  },
  user: null
}
res = {
  log: {},
  raw: {
    _closed: false,
    _contentLength: '10041',
    _defaultKeepAlive: true,
    _events: {},
    _eventsCount: 1,
    _expect_continue: false,
    _hasBody: true,
    _header:
      'HTTP/1.1 200 OK\r\naccess-control-allow-origin: *\r\naccess-control-allow-credentials: true\r\ncontent-type: application/json; charset=utf-8\r\ncontent-length: 10041\r\nDate: Fri, 16 Aug 2024 03:36:48 GMT\r\nConnection: close\r\n\r\n',
    _headerSent: true,
    _keepAliveTimeout: 72000,
    _last: true,
    _maxRequestsPerSocket: 0,
    _removedConnection: false,
    _removedContLen: false,
    _removedTE: false,
    _sent100: false,
    _trailer: '',
    chunkedEncoding: false,
    destroyed: false,
    finished: true,
    maxRequestsOnConnectionReached: false,
    outputData: [],
    outputSize: 0,
    req: {
      _consuming: false,
      _dumped: true,
      _events: {},
      _eventsCount: 1,
      _readableState: {
        awaitDrainWriters: null,
        buffer: [],
        bufferIndex: 0,
        highWaterMark: 16384,
        length: 0,
        pipes: []
      },
      aborted: false,
      client: {
        _closeAfterHandlingError: false,
        _events: {
          end: '[Array]'
        },
        _eventsCount: 9,
        _hadError: false,
        _host: null,
        _httpMessage: null,
        _parent: null,
        _paused: false,
        _pendingData: null,
        _pendingEncoding: '',
        _readableState: {
          awaitDrainWriters: null,
          buffer: [],
          bufferIndex: 0,
          highWaterMark: 16384,
          length: 0,
          pipes: []
        },
        _server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        },
        _sockname: null,
        _writableState: {
          bufferedIndex: 0,
          corked: 0,
          highWaterMark: 16384,
          length: 0,
          pendingcb: 1,
          writelen: 0
        },
        allowHalfOpen: true,
        connecting: false,
        parser: {
          0: null,
          _consumed: true,
          _headers: [],
          _url: '',
          incoming: '[Circular]',
          joinDuplicateHeaders: null,
          maxHeaderPairs: 2000,
          outgoing: null,
          socket: '[Circular]'
        },
        server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        }
      },
      complete: true,
      httpVersion: '1.1',
      httpVersionMajor: 1,
      httpVersionMinor: 1,
      joinDuplicateHeaders: null,
      method: 'GET',
      rawHeaders: [
        'cookie',
        'Hm_lvt_8b02a318fde5831da10426656a43d03c=1705886490; _ga=GA1.1.1809952881.1705886490; _ga_73YJPXJTLX=GS1.1.1705886489.1.1.1705887530.0.0.0',
        'accept-language',
        'zh-CN,zh;q=0.9',
        'accept-encoding',
        'gzip, deflate, br, zstd',
        'referer',
        'http://localhost:10000/camera',
        'sec-fetch-dest',
        'empty',
        'sec-fetch-mode',
        'cors',
        'sec-fetch-site',
        'same-origin',
        'sec-ch-ua-platform',
        '"Windows"',
        'user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
        'authorization',
        'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6ImxvbmciLCJwYXNzd29yZCI6IjEyMyIsImlhdCI6MTcyMzc3ODQ0NywiZXhwIjoxNzIzODAwMDQ3fQ.Y_O4aIedKeRPlm5VVLsQM1O80tkoBHqxCYqJfFmqlOo',
        'sec-ch-ua-mobile',
        '?0',
        'accept',
        'application/json, text/plain, */*',
        'sec-ch-ua',
        '"Not)A;Brand";v="99", "Google Chrome";v="127", "Chromium";v="127"',
        'cache-control',
        'no-cache',
        'pragma',
        'no-cache',
        'connection',
        'close',
        'host',
        'localhost:3002'
      ],
      rawTrailers: [],
      socket: {
        _closeAfterHandlingError: false,
        _events: {
          end: '[Array]'
        },
        _eventsCount: 9,
        _hadError: false,
        _host: null,
        _httpMessage: null,
        _parent: null,
        _paused: false,
        _pendingData: null,
        _pendingEncoding: '',
        _readableState: {
          awaitDrainWriters: null,
          buffer: [],
          bufferIndex: 0,
          highWaterMark: 16384,
          length: 0,
          pipes: []
        },
        _server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        },
        _sockname: null,
        _writableState: {
          bufferedIndex: 0,
          corked: 0,
          highWaterMark: 16384,
          length: 0,
          pendingcb: 1,
          writelen: 0
        },
        allowHalfOpen: true,
        connecting: false,
        parser: {
          0: null,
          _consumed: true,
          _headers: [],
          _url: '',
          incoming: '[Circular]',
          joinDuplicateHeaders: null,
          maxHeaderPairs: 2000,
          outgoing: null,
          socket: '[Circular]'
        },
        server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        }
      },
      statusCode: null,
      statusMessage: null,
      upgrade: false,
      url: '/kilo/camera/list?pageNum=1&pageSize=10'
    },
    sendDate: true,
    shouldKeepAlive: false,
    socket: null,
    statusCode: 200,
    statusMessage: 'OK',
    strictContentLength: false,
    useChunkedEncodingByDefault: true,
    writable: true
  },
  request: {
    corsPreflightEnabled: false,
    id: 'req-1',
    log: {},
    params: {},
    query: {
      pageNum: '1',
      pageSize: '10'
    },
    raw: {
      _consuming: false,
      _dumped: true,
      _events: {},
      _eventsCount: 1,
      _readableState: {
        awaitDrainWriters: null,
        buffer: [],
        bufferIndex: 0,
        highWaterMark: 16384,
        length: 0,
        pipes: []
      },
      aborted: false,
      client: {
        _closeAfterHandlingError: false,
        _events: {
          end: '[Array]'
        },
        _eventsCount: 9,
        _hadError: false,
        _host: null,
        _httpMessage: null,
        _parent: null,
        _paused: false,
        _pendingData: null,
        _pendingEncoding: '',
        _readableState: {
          awaitDrainWriters: null,
          buffer: [],
          bufferIndex: 0,
          highWaterMark: 16384,
          length: 0,
          pipes: []
        },
        _server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        },
        _sockname: null,
        _writableState: {
          bufferedIndex: 0,
          corked: 0,
          highWaterMark: 16384,
          length: 0,
          pendingcb: 1,
          writelen: 0
        },
        allowHalfOpen: true,
        connecting: false,
        parser: {
          0: null,
          _consumed: true,
          _headers: [],
          _url: '',
          incoming: '[Circular]',
          joinDuplicateHeaders: null,
          maxHeaderPairs: 2000,
          outgoing: null,
          socket: '[Circular]'
        },
        server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        }
      },
      complete: true,
      httpVersion: '1.1',
      httpVersionMajor: 1,
      httpVersionMinor: 1,
      joinDuplicateHeaders: null,
      method: 'GET',
      rawHeaders: [
        'cookie',
        'Hm_lvt_8b02a318fde5831da10426656a43d03c=1705886490; _ga=GA1.1.1809952881.1705886490; _ga_73YJPXJTLX=GS1.1.1705886489.1.1.1705887530.0.0.0',
        'accept-language',
        'zh-CN,zh;q=0.9',
        'accept-encoding',
        'gzip, deflate, br, zstd',
        'referer',
        'http://localhost:10000/camera',
        'sec-fetch-dest',
        'empty',
        'sec-fetch-mode',
        'cors',
        'sec-fetch-site',
        'same-origin',
        'sec-ch-ua-platform',
        '"Windows"',
        'user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
        'authorization',
        'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6ImxvbmciLCJwYXNzd29yZCI6IjEyMyIsImlhdCI6MTcyMzc3ODQ0NywiZXhwIjoxNzIzODAwMDQ3fQ.Y_O4aIedKeRPlm5VVLsQM1O80tkoBHqxCYqJfFmqlOo',
        'sec-ch-ua-mobile',
        '?0',
        'accept',
        'application/json, text/plain, */*',
        'sec-ch-ua',
        '"Not)A;Brand";v="99", "Google Chrome";v="127", "Chromium";v="127"',
        'cache-control',
        'no-cache',
        'pragma',
        'no-cache',
        'connection',
        'close',
        'host',
        'localhost:3002'
      ],
      rawTrailers: [],
      socket: {
        _closeAfterHandlingError: false,
        _events: {
          end: '[Array]'
        },
        _eventsCount: 9,
        _hadError: false,
        _host: null,
        _httpMessage: null,
        _parent: null,
        _paused: false,
        _pendingData: null,
        _pendingEncoding: '',
        _readableState: {
          awaitDrainWriters: null,
          buffer: [],
          bufferIndex: 0,
          highWaterMark: 16384,
          length: 0,
          pipes: []
        },
        _server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        },
        _sockname: null,
        _writableState: {
          bufferedIndex: 0,
          corked: 0,
          highWaterMark: 16384,
          length: 0,
          pendingcb: 1,
          writelen: 0
        },
        allowHalfOpen: true,
        connecting: false,
        parser: {
          0: null,
          _consumed: true,
          _headers: [],
          _url: '',
          incoming: '[Circular]',
          joinDuplicateHeaders: null,
          maxHeaderPairs: 2000,
          outgoing: null,
          socket: '[Circular]'
        },
        server: {
          _connectionKey: '6:::1:3002',
          _connections: 1,
          _events: '[Object]',
          _eventsCount: 7,
          _handle: '[Object]',
          _unref: false,
          _usingWorkers: false,
          _workers: [],
          allowHalfOpen: true,
          connectionsCheckingInterval: 30000,
          headersTimeout: 60000,
          highWaterMark: 16384,
          httpAllowHalfOpen: false,
          keepAlive: false,
          keepAliveInitialDelay: 0,
          keepAliveTimeout: 72000,
          maxHeadersCount: null,
          maxRequestsPerSocket: 0,
          noDelay: true,
          pauseOnConnect: false,
          rejectNonStandardBodyWrites: false,
          requestTimeout: 0,
          requireHostHeader: true,
          timeout: 0
        }
      },
      statusCode: null,
      statusMessage: null,
      upgrade: false,
      url: '/kilo/camera/list?pageNum=1&pageSize=10'
    },
    user: null
  }
}
fastify.setErrorHandler((error, request, reply) => {
  // Log the stack trace
  console.error(error.stack)
  // Send a generic error response to the client
  reply.status(500).send({ error: 'Internal Server Error' })
})
// 检查文件是否存在 垃圾,全是这个下载是空的错误回答
/* fs.access(filePath, fs.constants.F_OK, err => {
      if (err) {
        reply.code(404).send({ error: 'File not found' })
      } else {
        const stream = fs.createReadStream(filePath)
        // 设置响应头以触发文件下载
        reply.header('Content-Disposition', `attachment; filename="${filename}"`)
        reply.header('Content-Type', 'application/octet-stream')
        // stream.pipe(reply.raw)
        stream.on('open', () => {
          console.count('🚀 ~ fastify.get :')
          stream.pipe(reply.raw)
        })
        stream.on('error', err => {
          console.error('Error reading file:', err)
          reply.code(500).send({ error: 'Error reading file' })
        })
      }
    }) */
// nvr 登陆
// https://182.0.0.18:8443/index/Login/LoginForm
// post
// {
//   LoginName: 'admin',
//   LoginPwd: 'super123'
// }

_a.$http
  .post('https://180.101.38.61:8443/index/Login/LoginForm', 'id=568870842324754&cameraIp=127.0.0.1', {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  })
  .then(res => {
    console.log(res)
  })

// const os = require('os')
// const arpCache = require('node-arp-cache')
// 获取本机IP地址
function getLocalIP() {
  const interfaces = os.networkInterfaces()
  for (const key in interfaces) {
    const addresses = interfaces[key]
    for (const address of addresses) {
      if (address.family === 'IPv4' && !address.internal) {
        return address.address
      }
    }
  }
  return null
}
// const IpsAndMacs = await arpCache.getIpsAndMacsInSubnet(startIP, endIP, subnetMask)
arp.getMAC(ip, function (err, macAddress) {
  if (!err) {
    // console.log(`IP 地址 ${ipAddress} 对应的 MAC 地址是：${macAddress}`)
    IpsAndMacs.push({ ip, mac: macAddress })
  } else {
    console.error('该IP不通：', ip)
  }
})

/* for (let i = start; i <= end; i++) {
  let ipAddress = localIPParts.slice(0, 3).join('.') + '.' + i
  // 将异步结果返回到IpsAndMacs数组中 封装promise
  let ips = await getMACWithPromise(ipAddress)
  console.log('🚀 ~ ips:', ips)
  if (ips.mac) {
    IpsAndMacs.push(ips)
  }
} */

/* let source = new EventSource('http://127.0.0.1:10000/api/kilo/camera/getSse')
source.onmessage = (event) => {
  console.log("🚀 ~ mounted ~ event:", event)
  // var data = JSON.parse(event.data)
  // console.log("🚀 ~ mounted ~ data:", data)
  // document.getElementById('data').innerHTML += '<p>' + data.time + ': ' + data.message + '</p>';
  // ElMessage.success(data)
}
source.onerror = (error) => {
  console.error('source failed:', error);
  console.log("🚀 ~ mounted ~ this.eventSource.readyState:", source.readyState, EventSource.CLOSED)
  if (source.readyState === EventSource.CLOSED) {
    // this.disconnectFromSSE();
    // source.close();
  }
}
this.source = source */

$(document).ready(function () {
  // 创建 MutationObserver 实例
  const observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      if (mutation.addedNodes.length > 0) {
        mutation.addedNodes.forEach(node => {
          if (node.tagName === 'IFRAME') {
            handleIframeLoad(node)
          }
        })
      }
    })
  })
  // 配置观察选项
  const config = { childList: true, subtree: true }
  // 开始观察 .layui-body 下的变化
  const targetNode = document.querySelector('.layui-body')
  observer.observe(targetNode, config)
  // 处理新添加的 iframe 加载完成后的逻辑
  function handleIframeLoad(iframe) {
    $(iframe).one('load', function () {
      const iframeSrc = iframe.src
      // 检查 iframe 的 src 是否为指定路径
      if (iframeSrc.includes('/index/SystemManage/ExternalDomain')) {
        // 获取 iframe 的文档对象
        const iframeDocument = iframe.contentDocument || iframe.contentWindow.document
        $(iframeDocument).find('#LocalDomaincode').prop('readonly', false)
        $(iframeDocument).find('#interconnectDomaincode').prop('readonly', false)
        // 修改 iframe 内部的 #LocalDomaincode 元素属性
        // const localDomainCode = $(iframeDocument).find('#LocalDomaincode');
        // if (localDomainCode.length) {
        //     localDomainCode.prop('readonly', false);
        //     console.log('Modified #LocalDomaincode to be non-readonly');
        // } else {
        //     console.log('#LocalDomaincode not found in the iframe');
        // }
      }
    })
  }
})

const user = {
  sysUserAccount: 'longfei',
  systemNo: 'CSSPCLIENT',
  showWindow: true
}
fetch('http://127.0.0.1:30001/face_verify', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(user)
})
  .then(response => {
    if (!response.ok) {
      throw new Error('Network response was not ok ' + response.statusText)
    }
    return response.json() // 解析JSON响应
  })
  .then(data => {
    console.log('Success:', data)
  })
  .catch(error => {
    console.error('Error:', error)
  })

const headerStyle = {
  font: { bold: true, color: '#007bff' },
  alignment: { horizontal: 'center' },
  border: { top: { style: 'thin' }, bottom: { style: 'thin' } }
}
// XLSX.utils.sheet_set_range_style(worksheet, 'A1:J1', headerStyle);
// XLSX.utils.sheet_set_row_style(worksheet, 0, headerStyle);
const range = XLSX.utils.decode_range(worksheet['!ref'])
for (let col = range.s.c; col <= range.e.c; col++) {
  const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col })
  if (!worksheet[cellAddress]) continue // 如果单元格不存在，则跳过
  worksheet[cellAddress].s = headerStyle // 应用样式
}

data.map(item => ({
  ID: item.id,
  摄像头IP: item.cameraIp,
  摄像头名称: item.cameraName,
  摄像头MAC: item.cameraMac,
  网关设备IP: item.gatewayDevIp,
  电房编号: item.roomNum,
  电房名称: item.roomName,
  摄像头类型: ['华为NVR', '枪机', '球机', '深港NVR'][item.cameraType],
  摄像头端口: item.cameraPort,
  国标ID: item.gbCode,
  对接视频国标ID: item.toStationCode,
  国标密码: item.gbPwd,
  区域: item.district,
  行业: ['输电', '变电', '配电', '火电', '核电', '风电', '水电', '储电', '虚拟电厂'][item.industry],
  SN号: item.snNum,
  厂商: item.manufacturer,
  设备版本号: item.devVersion,
  通道数: item.channelNum,
  操作系统: item.harmonyAuth,
  摄像头数量: item.cameraNum,
  SDK接入: ['否', '是'][item.isSdk],
  鸿蒙平台IP: item.harmonyPlatformIp,
  鸿蒙平台端口: item.harmonyPlatformPort,
  视频平台编码: item.stationCode,
  视频主站IP: item.stationIp,
  主站端口: item.stationPort,
  认证方式: ['MD5/SHA256', 'SHA256'][item.stationAuthType],
  '心跳周期(秒)': item.stationHeartbeat,
  协议版本: ['T.28181-2011', 'T.28181-2016', 'T.28181-2022'][item.stationProtocolVersion],
  '传输类型(tcp/udp)': item.stationSipTransType,
  注册刷新时长: item.stationRegisterRsTime,
  信道: item.stationChannel,
  主站启用: ['否', '是'][item.stationEnable],
  失败信息: item.failMsg,
  创建时间: item.createTime,
  更新时间: item.updateTime,
  摄像头用户名: item.cameraUsername,
  摄像头密码: item.cameraPwd,
  摄像头旧密码: item.cameraOldPwd,
  激活密码: item.activatePwd,
  状态: { 0: '初始状态', 1: '主站完成', 2: '鸿蒙完成', 3: '主站鸿蒙完成', 5: '配置成功', 4: '设备已离线', 6: 'NVR在线', 7: '设备掉线' }[item.state]
  // '是否鸿蒙', '鸿蒙平台用户名','创建者', '更新者','通道编码'
}))

function fetchWithTimeout(url, options = {}, timeout = 3000) {
  const controller = new AbortController()
  const signal = controller.signal

  // 设置超时定时器
  const timeoutId = setTimeout(() => {
    controller.abort() // 中止请求
  }, timeout)

  return fetch(url, { ...options, signal }) // 发起 fetch 请求
    .then(response => {
      clearTimeout(timeoutId) // 清除定时器
      return response
    })
    .catch(error => {
      clearTimeout(timeoutId) // 清除定时器
      if (error.name === 'AbortError') {
        throw new Error('请求超时') // 抛出自定义超时错误
      }
      throw error // 抛出其他错误
    })
}
const batchSize = 100 // 每次提交100个
arr = temp1.data
for (let i = 0; i < arr.length; i += 100) {
  const batchData = arr.slice(i, i + batchSize)
  // temp1.map(i=>_a.$http.put('/ipMacManage', { id:i.id, substation:aa.find(i=>i.line==i.line)?.substation || ''}))
  await Promise.allSettled(batchData.map(i => _a.$http.put('/ipMacManage', { id: i.id, substation: aa.find(i => i.line == i.line)?.substation || '' })))
}

const handleImport = evt => {
  const file = evt.target.files[0]

  const reader = new FileReader()
  reader.readAsArrayBuffer(file)
  // reader.readAsText(file, 'gb2312')
  reader.onload = e => {
    const data = new Uint8Array(e.target.result)
    const workbook = XLSX.read(data, { type: 'array' })
    let jsonData = []
    // 去掉最后的空白表
    for (let i = 0; i < workbook.SheetNames.length; i++) {
      const firstSheetName = workbook.SheetNames[i]
      let worksheet = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName])
      jsonData = jsonData.concat(worksheet)
    }
    console.log('🚀 ~ handleImport ~ jsonData:', jsonData)
    return
  }
}
