import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { getToken, getUser, isStaff } from './api'
import { CartProvider } from './cart'
import Layout from './components/Layout'
import StoreLayout from './components/StoreLayout'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import Categories from './pages/Categories'
import Inventory from './pages/Inventory'
import Orders from './pages/Orders'
import AdminChat from './pages/AdminChat'
import AdminChatbot from './pages/AdminChatbot'
import AdminShipping from './pages/AdminShipping'
import AdminPayments from './pages/AdminPayments'
import AdminVouchers from './pages/AdminVouchers'
import AdminBanners from './pages/AdminBanners'
import StoreHome from './pages/store/Home'
import ProductDetail from './pages/store/ProductDetail'
import Cart from './pages/store/Cart'
import Checkout from './pages/store/Checkout'
import { GuidePage, PaymentInfoPage, ShippingInfoPage } from './pages/store/Info'
import OrderSuccess from './pages/store/OrderSuccess'
import Account from './pages/store/Account'

/** Chỉ nhân viên / quản trị mới vào được khu quản lý */
function RequireStaff({ children }: { children: ReactElement }) {
  if (!getToken()) return <Navigate to="/login" replace />
  if (!isStaff(getUser())) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      {/* Cửa hàng dành cho khách hàng */}
      <Route element={<CartProvider><StoreLayout /></CartProvider>}>
        <Route path="/" element={<StoreHome />} />
        <Route path="/san-pham/:slug" element={<ProductDetail />} />
        <Route path="/gio-hang" element={<Cart />} />
        <Route path="/thanh-toan" element={<Checkout />} />
        <Route path="/dat-hang-thanh-cong" element={<OrderSuccess />} />
        <Route path="/tai-khoan" element={<Account />} />
        <Route path="/huong-dan-mua-hang" element={<GuidePage />} />
        <Route path="/phi-van-chuyen" element={<ShippingInfoPage />} />
        <Route path="/hinh-thuc-thanh-toan" element={<PaymentInfoPage />} />
      </Route>

      {/* Đăng nhập / đăng ký dùng chung cho khách hàng và nhân viên */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* Khu quản lý của nhân viên */}
      <Route path="/admin" element={<RequireStaff><Layout /></RequireStaff>}>
        <Route index element={<Dashboard />} />
        <Route path="orders" element={<Orders />} />
        <Route path="chat" element={<AdminChat />} />
        <Route path="chatbot" element={<AdminChatbot />} />
        <Route path="shipping" element={<AdminShipping />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="vouchers" element={<AdminVouchers />} />
        <Route path="banners" element={<AdminBanners />} />
        <Route path="products" element={<Products />} />
        <Route path="categories" element={<Categories />} />
        <Route path="inventory" element={<Inventory />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
