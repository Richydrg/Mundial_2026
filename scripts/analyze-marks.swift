import Foundation
import CoreGraphics
import ImageIO

struct Box {
    let x: Int
    let y: Int
    let w: Int
    let h: Int
}

struct MatchBoxes {
    let home: Box
    let draw: Box
    let away: Box
}

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let names = ["Icela", "Jan", "Jorge", "Lalito", "Luis", "Memito", "Memo", "Oscar", "Richy"]

func makeRows(xHome: Int, xDraw: Int, xAway: Int, y0: Double, rowStep: Double) -> [MatchBoxes] {
    (0..<36).map { index in
        let y = Int((y0 + Double(index) * rowStep).rounded())
        return MatchBoxes(
            home: Box(x: xHome, y: y, w: 23, h: 12),
            draw: Box(x: xDraw, y: y, w: 23, h: 12),
            away: Box(x: xAway, y: y, w: 23, h: 12)
        )
    }
}

let leftRows = makeRows(xHome: 309, xDraw: 517, xAway: 681, y0: 162, rowStep: 18.85)
let rightRows = makeRows(xHome: 790, xDraw: 983, xAway: 1192, y0: 162, rowStep: 18.85)
let boxes = leftRows + rightRows

func loadImage(_ url: URL) -> (data: [UInt8], width: Int, height: Int, bytesPerRow: Int)? {
    guard
        let source = CGImageSourceCreateWithURL(url as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { return nil }

    let width = image.width
    let height = image.height
    let bytesPerRow = width * 4
    var data = [UInt8](repeating: 0, count: height * bytesPerRow)
    let colorSpace = CGColorSpaceCreateDeviceRGB()

    guard let context = CGContext(
        data: &data,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: bytesPerRow,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return nil }

    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return (data, width, height, bytesPerRow)
}

func score(box: Box, image: (data: [UInt8], width: Int, height: Int, bytesPerRow: Int)) -> Double {
    var dark = 0
    var total = 0
    let insetX = 3
    let insetY = 2
    let minX = max(0, box.x + insetX)
    let maxX = min(image.width - 1, box.x + box.w - insetX)
    let minY = max(0, box.y + insetY)
    let maxY = min(image.height - 1, box.y + box.h - insetY)

    for y in minY...maxY {
        for x in minX...maxX {
            let offset = y * image.bytesPerRow + x * 4
            let r = Double(image.data[offset])
            let g = Double(image.data[offset + 1])
            let b = Double(image.data[offset + 2])
            let luma = 0.299 * r + 0.587 * g + 0.114 * b
            if luma < 145 { dark += 1 }
            total += 1
        }
    }

    return total == 0 ? 0 : Double(dark) / Double(total)
}

for name in names {
    let url = root.appendingPathComponent("assets/\(name).jpeg")
    guard let image = loadImage(url) else {
        print("\(name): no se pudo leer")
        continue
    }

    print("## \(name)")
    for (index, group) in boxes.enumerated() {
        let s = [
            "H": score(box: group.home, image: image),
            "D": score(box: group.draw, image: image),
            "A": score(box: group.away, image: image),
        ]
        let sorted = s.sorted { $0.value > $1.value }
        let best = sorted[0]
        let second = sorted[1]
        let mark = best.value > 0.055 && best.value > second.value * 1.25 ? best.key : "?"
        print(String(format: "%02d %@ H=%.3f D=%.3f A=%.3f", index + 1, mark, s["H"]!, s["D"]!, s["A"]!))
    }
}
