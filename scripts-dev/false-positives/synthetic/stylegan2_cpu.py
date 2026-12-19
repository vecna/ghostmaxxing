"""Minimal StyleGAN2 generator in plain PyTorch (CPU), for the weights of
BasicSR's StyleGAN2Generator (rosinality layout). No compiled operation."""
import math
import torch
import torch.nn.functional as F

SQRT2 = math.sqrt(2.0)


def _kernel():
    k = torch.tensor([1.0, 3.0, 3.0, 1.0])
    k = k[None, :] * k[:, None]
    return k / k.sum()


def upfirdn2d(x, kernel, up=1, pad=(0, 0)):
    b, c, h, w = x.shape
    if up > 1:
        z = x.new_zeros(b, c, h * up, w * up)
        z[:, :, ::up, ::up] = x
        x = z
    x = F.pad(x, [pad[0], pad[1], pad[0], pad[1]])
    k = torch.flip(kernel, [0, 1])[None, None].repeat(c, 1, 1, 1)
    return F.conv2d(x, k, groups=c)


class Generator:
    def __init__(self, params, size=512):
        self.p = params
        self.log_size = int(math.log2(size))
        self.n_latent = self.log_size * 2 - 2
        self.kernel = _kernel() * 4.0

    def _linear(self, x, name, lr_mul=1.0, act=False):
        w = self.p[name + '.weight']
        b = self.p[name + '.bias'] * lr_mul
        out = F.linear(x, w * ((1.0 / math.sqrt(w.shape[1])) * lr_mul))
        if act:
            return F.leaky_relu(out + b, 0.2) * SQRT2
        return out + b

    def mapping(self, z):
        x = z * torch.rsqrt(torch.mean(z ** 2, dim=1, keepdim=True) + 1e-8)
        for i in range(1, 9):
            x = self._linear(x, f'style_mlp.{i}', lr_mul=0.01, act=True)
        return x

    def _modconv(self, x, style, name, upsample=False, demod=True):
        W = self.p[name + '.modulated_conv.weight']
        _, out_c, in_c, k, _ = W.shape
        b, _, h, w = x.shape
        s = self._linear(style, name + '.modulated_conv.modulation').view(b, 1, in_c, 1, 1)
        weight = (1.0 / math.sqrt(in_c * k * k)) * W * s
        if demod:
            weight = weight * torch.rsqrt(weight.pow(2).sum([2, 3, 4]) + 1e-8).view(b, out_c, 1, 1, 1)
        if upsample:
            x = x.reshape(1, b * in_c, h, w)
            weight = weight.transpose(1, 2).reshape(b * in_c, out_c, k, k)
            out = F.conv_transpose2d(x, weight, padding=0, stride=2, groups=b)
            out = out.view(b, out_c, *out.shape[2:4])
            return upfirdn2d(out, self.kernel, pad=(1, 1))
        x = x.reshape(1, b * in_c, h, w)
        out = F.conv2d(x, weight.view(b * out_c, in_c, k, k), padding=k // 2, groups=b)
        return out.view(b, out_c, *out.shape[2:4])

    def _styleconv(self, x, style, name, noise, upsample=False):
        out = self._modconv(x, style, name, upsample=upsample)
        out = out + self.p[name + '.weight'] * noise
        return F.leaky_relu(out + self.p[name + '.activate.bias'].view(1, -1, 1, 1), 0.2) * SQRT2

    def _torgb(self, x, style, name, skip=None):
        out = self._modconv(x, style, name, demod=False) + self.p[name + '.bias']
        if skip is not None:
            out = out + upfirdn2d(skip, self.kernel, up=2, pad=(2, 1))
        return out

    @torch.no_grad()
    def synthesis(self, latent):
        """latent: (batch, n_latent, 512) in W+. Returns images in [-1, 1]. The noise maps are the fixed ones of the checkpoint."""
        b = latent.shape[0]
        n = lambda i: self.p[f'noises.noise{i}']
        out = self.p['constant_input.weight'].repeat(b, 1, 1, 1)
        out = self._styleconv(out, latent[:, 0], 'style_conv1', n(0))
        skip = self._torgb(out, latent[:, 1], 'to_rgb1')
        i = 1
        for j in range(self.log_size - 2):
            out = self._styleconv(out, latent[:, i], f'style_convs.{2 * j}', n(2 * j + 1), upsample=True)
            out = self._styleconv(out, latent[:, i + 1], f'style_convs.{2 * j + 1}', n(2 * j + 2))
            skip = self._torgb(out, latent[:, i + 2], f'to_rgbs.{j}', skip)
            i += 2
        return skip


def load(path):
    return Generator(torch.load(path, map_location='cpu', weights_only=True))


def to_uint8(img):
    return ((img.clamp(-1, 1) + 1) * 127.5).round().byte().permute(0, 2, 3, 1).numpy()
