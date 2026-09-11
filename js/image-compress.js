const sharp = require('sharp');
const fs = require('fs-extra');
const path = require('path');

/**
 * 图片批量压缩工具
 * @param {string} inputDir - 源图片文件夹路径
 * @param {string} outputDir - 压缩后图片输出路径
 * @param {number} quality - 压缩质量（0-100，默认80）
 * @param {string} format - 输出格式（默认保留原格式，可选 jpg/png/webp）
 */
async function compressImages(inputDir, outputDir, quality = 80, format = null) {
  // 检查输入文件夹是否存在
  if (!await fs.pathExists(inputDir)) {
    console.error(`❌ 输入文件夹不存在：${inputDir}`);
    return;
  }

  // 创建输出文件夹（不存在则创建）
  await fs.ensureDir(outputDir);

  // 读取文件夹内所有文件
  const files = await fs.readdir(inputDir);
  const imageExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif']; // 支持的图片格式

  let successCount = 0;
  let failCount = 0;

  console.log(`🚀 开始压缩图片，共检测到 ${files.length} 个文件`);

  for (const file of files) {
    const filePath = path.join(inputDir, file);
    const fileExt = path.extname(file).toLowerCase();
    const fileName = path.basename(file, fileExt);

    // 过滤非图片文件
    if (!imageExts.includes(fileExt)) {
      console.log(`⏩ 跳过非图片文件：${file}`);
      continue;
    }

    try {
      // 初始化sharp实例
      let image = sharp(filePath);
      // 获取原图片信息（用于保留尺寸）
      const metadata = await image.metadata();

      // 设置压缩质量和输出格式
      const outputFormat = format || fileExt.slice(1); // 去掉扩展名的点
      image = image[outputFormat]({ quality })
        .resize(metadata.width, metadata.height); // 保持原尺寸

      // 输出文件路径
      const outputFilePath = path.join(outputDir, `${fileName}.${outputFormat}`);
      // 写入压缩后的图片
      await image.toFile(outputFilePath);

      successCount++;
      console.log(`✅ 压缩成功：${file} → ${outputFilePath}`);
    } catch (error) {
      failCount++;
      console.error(`❌ 压缩失败：${file}，错误：${error.message}`);
    }
  }

  // 输出统计结果
  console.log(`
📊 压缩完成！
✅ 成功：${successCount} 个
❌ 失败：${failCount} 个
📁 输出目录：${outputDir}
  `);
}

// 示例调用（修改为你的实际路径）
compressImages(
  './original-images', // 源图片文件夹（需手动创建并放入图片）
  './compressed-images', // 输出文件夹（自动创建）
  80, // 压缩质量（值越小压缩率越高，画质越低）
  'jpg' // 统一输出为jpg格式（可选，传null则保留原格式）
);